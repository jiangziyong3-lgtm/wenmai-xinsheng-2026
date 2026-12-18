import { startServer } from './serve.mjs'
import { spawn } from 'node:child_process'
const server=await startServer()
const url=server.origin+'/'
console.log('请保持此窗口开启。浏览器未自动打开时，请访问',url)
if(process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})
