// This constant runs only in QuickJS. Source and input arrive as JSON data.
// Never expose host functions, loaders, handles or a host exception to the guest.
export const program = String.raw`
(() => {
 const {source,input,mode} = JSON.parse(globalThis.job);
 delete globalThis.job;
 const encode = JSON.stringify;
 const finite = Number.isFinite;
 const getPrototype = Object.getPrototypeOf;
 const plain = Object.prototype;
 const array = Array.isArray;
 let fn;
 try { fn = new Function("$json","$index","$items", '"use strict";\n' + source); }
 catch {return "CODE_SYNTAX";}
 let value;
 try {
  if (mode==="each") value = input.map(item=>fn(item.json,item.index));
  else if(mode==="all") value = fn(input,undefined,input);
  else value = fn(input);
 }
 catch {return "CODE_RUNTIME";}
 try {
   return encode(value, (_, v) => {
    const type = typeof v;
    if (v===null || type==="boolean" || type==="string" || (type==="number" && finite(v))) return v;
    if(type==="object" && (array(v) || getPrototype(v)===plain || getPrototype(v)===null))return v;
    throw "invalid";
   });
 } catch {return "CODE_OUTPUT";}
})()
`;
