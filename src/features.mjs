import {readFileSync,writeFileSync,watchFile} from 'node:fs'
import {createInterface} from 'node:readline/promises'
import {fileURLToPath} from 'node:url'

const file=new URL('../.inline-features',import.meta.url)
const modes=new Map([
 ['both','星球菜单 + 状态栏数字'],
 ['orbit','只开星球菜单'],
 ['usage','只开状态栏数字'],
 ['off','全部关闭，恢复原生界面']
])

function readMode(){
 try{
  const value=readFileSync(file,'utf8').trim()
  if(modes.has(value))return value
  console.warn('Invalid .inline-features setting')
 }catch(error){if(error.code!=='ENOENT')throw error}
 return 'both'
}

export function features(){
 const mode=readMode()
 return {
  orbit:process.env.CODEX_INLINE_ORBIT!=='0'&&(mode==='both'||mode==='orbit'),
  usage:mode==='both'||mode==='usage'
 }
}

export function watchFeatures(change){
 watchFile(file,{interval:500},()=>{
  try{change(features())}
  catch(error){console.warn('Inline settings:',error.message)}
 })
}

async function choose(){
 const current=readMode()
 console.log('Codex Inline    当前选择 · '+modes.get(current)+'\n')
 const options=[...modes.keys()]
 options.forEach((key,i)=>console.log('  '+(i+1)+'  '+modes.get(key)))
 if(process.env.CODEX_INLINE_ORBIT==='0')console.warn('环境变量 CODEX_INLINE_ORBIT=0 会禁用星球菜单。')
 const input=createInterface({input:process.stdin,output:process.stdout})
 try{
  const answer=(await input.question('\n输入编号并回车，直接回车退出 > ')).trim()
  if(!answer)return
  const key=options[Number(answer)-1]
  if(!key)throw Error('编号无效，未更改设置。')
  writeFileSync(file,key+'\n')
  console.log('已保存 · '+modes.get(key))
 }finally{input.close()}
}

if(process.argv[1]===fileURLToPath(import.meta.url))choose().catch(error=>{
 console.error(error.message)
 process.exitCode=1
})
