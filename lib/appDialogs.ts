// Uygulama içi, tarayıcı otomasyonunun erişebildiği DOM onayları.
type Answer = string | boolean | null
let tail: Promise<unknown> = Promise.resolve()
function ask(message: string, kind: 'confirm' | 'prompt' | 'notice', initial = ''): Promise<Answer> {
  const run = () => new Promise<Answer>((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-labelledby', 'yt-dialog-title')
    dialog.className = 'yt-app-dialog'
    dialog.style.cssText = 'pointer-events:auto;position:fixed;inset:0;margin:auto;width:min(92vw,480px);max-height:85dvh;overflow:auto;background:#171b20;color:#f1f5f9;border:1px solid #475569;border-radius:14px;padding:22px;box-shadow:0 20px 80px #0009;z-index:2147483647'
    const title = document.createElement('h2'); title.id = 'yt-dialog-title'; title.textContent = kind === 'notice' ? 'Bilgilendirme' : kind === 'prompt' ? 'Bilgi giriniz' : 'İşlem onayı'; title.style.cssText = 'font-size:18px;font-weight:600;margin-bottom:14px'; dialog.append(title)
    const body = document.createElement('p'); body.textContent = message; body.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.6'; dialog.append(body)
    const input = document.createElement('textarea'); input.value = initial; input.setAttribute('aria-label', message); input.style.cssText = 'width:100%;margin-top:14px;padding:10px;background:#0f172a;color:white;border:1px solid #64748b;border-radius:8px'; if(kind==='prompt') dialog.append(input)
    const buttons = document.createElement('div'); buttons.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;margin-top:20px;flex-wrap:wrap'; dialog.append(buttons)
    let answer: Answer = kind === 'confirm' ? false : null
    const finish = (value: Answer) => { answer = value; dialog.close() }
    const button = (label: string, primary: boolean, fn: () => void) => { const b = document.createElement('button'); b.type='button'; b.textContent=label; b.style.cssText=`padding:10px 16px;border-radius:8px;border:1px solid #64748b;background:${primary?'#047857':'#334155'};color:white;font-weight:600;cursor:pointer`; b.addEventListener('click',fn); buttons.append(b); return b }
    const cancel = kind === 'notice' ? null : button('İptal',false,()=>finish(kind==='confirm'?false:null))
    const ok = button('Tamam',true,()=>finish(kind==='prompt'?input.value:true))
    dialog.addEventListener('close',()=>{dialog.remove();resolve(answer)},{once:true})
    document.body.append(dialog)
    try { dialog.showModal(); (kind==='prompt'?input:cancel||ok).focus() } catch { dialog.remove(); resolve(answer) }
  })
  const next = tail.then(run,run); tail = next.catch(()=>undefined); return next
}
export async function appConfirm(message: string): Promise<boolean> { return (await ask(message,'confirm')) === true }
export async function appPrompt(message: string, initial = ''): Promise<string|null> { const value = await ask(message,'prompt',initial); return typeof value==='string'?value:null }
export function appNotice(message: string): void { void ask(message,'notice') }
