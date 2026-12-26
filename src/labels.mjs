// In-memory aliases only. Use the first user task, never later turns.
export function brief(question='',original='',folder=''){
 const raw=(question||original).split('# My request:').at(-1)
 const text=raw.replace(/https?:\/\/\S+/gi,' ').replace(/[A-Za-z]:[\\/][^\s，。]+/g,' ').replace(/\s+/g,' ').trim()
 const known=raw.match(/\b(?:VS\s?Code|Codex|Dashboard|Windows|ChatGPT|Excel|PowerShell|Python|React|Node\.?js|DQ\d+\w*)\b/i)
 const explicit=raw.match(/([a-zA-Z][\w.-]{1,24}|[\u4e00-\u9fa5]{2,8})(?:这个|的)?项目(?:中|里|的|下|，|\s)/)?.[1]?.replace(/^(?:请|帮我|给|修复|排查|在|看看|这个)+/,'')
 const project=explicit||(/codex-inline|\bcoex\b/i.test(raw)?'Codex':known?known[0].replace(/^codex$/i,'Codex').replace(/^dq/i,'DQ'):
  raw.match(/(?:项目|仓库|目录)[「“\s]*([a-z][\w-]+)/i)?.[1]||
  (/^(?:tools|games|workspace|desktop|downloads|documents|chatgpt)$/i.test(folder)?'':folder.slice(0,18)))
 const problems=[
  [/侧边栏.*(?:名字|标题|短句|短名)/,'侧栏短标题修复'],
  [/鹈鹕.*自行车/,'鹈鹕骑车动画'],
  [/快捷键|热键/,/截图/.test(text)?'截图快捷键冲突':/失效|没反应/.test(text)?'快捷键失效排查':'快捷键配置'],
  [/原图标|冷启动/,'原图标启动修复'],
  [/存档/,/读|脚本/.test(text)?'存档读取脚本':'存档管理'],
  [/建模|模型替换/,'角色建模修复'],
  [/状态栏/,/逻辑|修复|问题/.test(text)?'状态栏逻辑修复':'状态栏优化'],
  [/历史.*用量|用量.*历史/,'历史用量统计'],
  [/(?:用量|额度|上下文|[Cc]odex).*(?:面板|收起|展开)|(?:面板|收起|展开).*(?:用量|额度|上下文)/,'用量面板重构'],
  [/上下文.*缓存|缓存.*额度|额度.*上下文/,'额度监控安装'],
  [/插件/,/找|推荐/.test(text)?'插件调研':'插件配置'],
  [/启动.*(?:失败|报错|故障|异常)/,'启动故障排查']
 ]
 const topic=problems.find(([pattern])=>pattern.test(text))?.[1]
 const clean=s=>s.replace(/^(?:请|帮我|麻烦|我想|能否|需要|给我|看一下|看下|这个|按照|实现|一下|\s)+/g,'').trim()
 const short=clean(original)
 const clauses=text.split(/[，。；,!?？！\n]/).map(clean).filter(x=>x.length>=3)
 const intent=/(修复|排查|优化|改进|重构|迁移|安装|导出|导入|统计|实现|配置|开发|检查|添加|删除|更新|同步|生成|重写|测试|分析|升级|接入|部署|清理)/
 const taskClause=clauses.find(x=>intent.test(x)&&!x.includes('记录进程'))
 const failure=clauses.find(x=>/失效|异常|报错|冲突|闪退|卡顿|超时|打不开|无法/.test(x))
 const condense=s=>clean(s).replace(/(?:能不能|可不可以|是否可以|我这边|现在|有一个|出现了?|这个|一下|帮忙|帮我|的问题|的问题是|进行|的时候|我的|目前|希望|需要|请你|给我|我想要)/g,'').trim()
 const selected=failure||taskClause
 const action=selected?.match(intent)?.[1]
 const subject=selected&&condense(selected.replace(intent,'')).replace(/^的/,'')
 const inferred=subject&&subject.length>=2?subject.slice(0,14)+(action||'排查'):''
 const clause=text.split(/[，。；,!?？！]/).map(clean).find(x=>x.length>=4)
 const fallback=short&&short.length<=18?short:inferred||condense(clause||short).slice(0,16)
 const spec=raw.match(/[\\/]([\w-]+)[-_]spec\.md/i)?.[1]
 const task=topic||(spec?(spec==='inline-usage'?'用量面板实施':spec+' 规格实施'):fallback)
 if(!task)return project
 return (project&&!task.toLowerCase().includes(project.toLowerCase())?project+' ':'')+task
}
