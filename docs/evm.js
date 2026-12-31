import { cached, read } from "./evidence.js";
export function decimal(units, places) {
  const sign = units < 0n ? "-" : "";
  const digits = String(units < 0n ? -units : units).padStart(places + 1, "0");
  return sign + (places ? (digits.slice(0, -places) + "." +
    digits.slice(-places)).replace(/\.?0+$/, "") : digits);
}

// The same address can identify different assets on different networks.
const wrapped = "0x4200000000000000000000000000000000000006";
export const networks = {
  ethereum: [1,"Ethereum","0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2","WETH"],
  bsc: [56,"BNB Smart Chain","0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c","WBNB"],
  base: [8453,"Base",wrapped,"WETH"],
  "arbitrum-one": [42161,"Arbitrum One","0x82af49447d8a07e3bd95bd0d56f35241523fbab1","WETH"],
  "polygon-bor": [137,"Polygon PoS","0x3c499c542cef5e3811e1192ce70d8cc03d5c3359","USDC"],
  optimism: [10,"OP Mainnet",wrapped,"WETH"],
  "avalanche-c-chain": [43114,"Avalanche C-Chain","0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7","WAVAX"]
};
const slots=[
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
  "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
  "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50"
];
export async function inspectToken(chain,address,send=read){
  if(!Object.hasOwn(networks,chain) || typeof address!=="string" || !/^0x[0-9a-fA-F]{40}$/.test(address))
    throw Error("Choose a supported network and enter a 42-character contract address starting with 0x.");
  address=address.toLowerCase();
  const load=()=>snapshot(chain,address,send);
  return send===read ? cached("evm:"+chain+":"+address,30000,load) : load();
}

async function snapshot(chain,address,send){
  const [id,name]=networks[chain];
  const source="https://"+chain+"-rpc.publicnode.com";
  const batch=async calls=>{
    const payload=calls.map(([method,...params],id)=>({id,jsonrpc:"2.0",method,params}));
    const rows=await send(source,payload,14000).catch(()=>null);
    if(!Array.isArray(rows)) throw Error("RPC unavailable or rate limited. Retry in a minute.");
    if(rows.some(x=>[429,-32029].includes(x?.error?.code)))
      throw Error("RPC rate limit. Retry in a minute.");
    return calls.map((_,i)=>{
      const matches=rows.filter(x=>x?.id===i);
      return matches.length===1 && matches[0].jsonrpc==="2.0" && !matches[0].error?matches[0].result:null;
    });
  };
  const [network,block]=await batch([["eth_chainId"],["eth_blockNumber"]]);
  if(network!=="0x"+id.toString(16) || typeof block!=="string" || !/^0x[1-9a-f][0-9a-f]{0,15}$/i.test(block)) throw Error("Could not confirm network and block. Try again.");
  const [code,supply,precision,owner,paused,implementation,admin,beacon]=await batch([
    ["eth_getCode",address,block],
    ...["0x18160ddd","0x313ce567","0x8da5cb5b","0x5c975abb"].map(data=>["eth_call",{to:address,data},block]),
    ...slots.map(slot=>["eth_getStorageAt",address,slot,block])
  ]);
  if(code==="0x") throw Error("No contract at this address on "+name+". Check the selected network.");
  const word=x=>typeof x==="string"&&/^0x[0-9a-f]{64}$/i.test(x);
  if(typeof code!=="string"||!/^0x([0-9a-f]{2})+$/i.test(code)||!word(supply)||!word(precision)||BigInt(precision)>255n)
    throw Error("Could not verify token supply and decimals. Check the contract or retry later.");
  const addr=x=>!word(x)||!/^0x0{24}[0-9a-f]{40}$/i.test(x)?"Unknown":BigInt(x)===0n?"Zero address":"0x"+x.slice(-40);
  const pause=word(paused)&&BigInt(paused)<=1n?(BigInt(paused)?"Yes":"No"):"Unknown";
  const flags=[];
  if(pause==="Yes") flags.push("paused() reports an active pause. Transfers may be restricted.");
  if(addr(owner).startsWith("0x")) flags.push("An owner address is reported. Review its permissions.");
  if([implementation,admin,beacon].some(x=>addr(x).startsWith("0x")))
    flags.push("A standard proxy slot is populated. Contract behavior may change after an upgrade.");
  if(pause==="Unknown"||[owner,implementation,admin,beacon].some(x=>addr(x)==="Unknown"))
    flags.push("Some controls could not be read. Unknown does not mean disabled.");
  const report={at:Date.now(),block:BigInt(block).toString(),name,address,flags,
    facts:{"Total supply":decimal(BigInt(supply),Number(precision)),Decimals:Number(precision),
      "Owner · owner()":addr(owner),"Paused · paused()":pause,
      "ERC-1967 implementation":addr(implementation),"ERC-1967 admin":addr(admin),"ERC-1967 beacon":addr(beacon)}};
  return {...report,chain,chainId:id,source,
    warning:"Contract responses may be misleading. This cannot establish safety, liquidity, taxes or sellability."};
}
