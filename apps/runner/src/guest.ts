// This constant runs only in QuickJS. Source and input arrive as JSON data.
// Never expose host functions, loaders, handles or a host exception to the guest.
export const program = String.raw`
(() => {
 const {source,input} = JSON.parse(globalThis.job);
 delete globalThis.job;
 const encode = JSON.stringify;
 const finite = Number.isFinite;
 const getPrototype = Object.getPrototypeOf;
 const plain = Object.prototype;
 const array = Array.isArray;
 let fn;
 try { fn = new Function("$json", '"use strict";\n' + source); }
 catch {return "CODE_SYNTAX";}
 let value;
 try {value = fn(input);}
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
