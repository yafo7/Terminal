// The scripted transmission has its own two recordings. A free-form line
// belongs to the player: never pass it to a remote voice or a server.
export function localVoice(text:string,voices:SpeechSynthesisVoice[]){
  const language=/[\u3400-\u9fff]/.test(text)?'zh':'en';
  const choices=voices.filter(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===language);
  const score=(v:SpeechSynthesisVoice)=>
    (/^(en-GB|zh-CN)$/i.test(v.lang)?2:0)+
    (/\b(George|Daniel|David|Mark|James|Danny|Kangkang|Yunxi|Yunyang|male)\b/i.test(v.name)?4:0);
  return choices.sort((a,b)=>score(b)-score(a))[0];
}

export function readLocally(text:string,volume:number,receiver=false){
  if(!text||volume<=0||typeof speechSynthesis==='undefined'||typeof SpeechSynthesisUtterance==='undefined')return;
  const voice=localVoice(text,speechSynthesis.getVoices());
  if(!voice)return;
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.voice=voice;
  utterance.lang=voice.lang;
  utterance.rate=.93;
  if(receiver)utterance.pitch=1.06;
  utterance.volume=Math.min(1,volume);
  let started=false,stopped=false;
  let done!:()=>void;
  const finished=new Promise<void>(resolve=>{done=resolve});
  let timer:ReturnType<typeof setTimeout>;
  const finish=()=>{
    if(stopped)return;
    stopped=true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',stop);
    done();
  };
  const stop=()=>{
    if(stopped)return;
    finish();
    speechSynthesis.cancel();
  };
  // Some embedded browsers advertise a local voice but never dispatch an
  // error when it cannot start. A missing voice must not strand the camera.
  timer=setTimeout(stop,2400);
  utterance.onstart=()=>{
    if(stopped)return;
    started=true;
    clearTimeout(timer);
    timer=setTimeout(stop,Math.max(4000,Array.from(text).length*520+2000));
  };
  utterance.onend=utterance.onerror=finish;
  document.addEventListener('visibilitychange',stop);
  try{speechSynthesis.speak(utterance)}catch{finish()}
  return {finished,stop,get started(){return started},get subtitle(){return started&&!stopped?text:''}};
}
