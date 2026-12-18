import { startServer } from './serve.mjs'
import { spawn } from 'node:child_process'
const server=await startServer({})
const url=server.origin+'/town/index.html?pace=demo'
console.log(url)
if(process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})
