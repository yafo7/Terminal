import { defineConfig } from 'vite';
import { roomRoots, roomPackage } from '../scripts/room-index.ts';
import { isAbsolute, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playerAssets,playerOut } from '../scripts/game-assets.ts';

export default defineConfig(({mode})=>{
  const player=mode==='player';
  return {
  appType:'mpa',
  base:player?'./':'/',
  plugins:[{
    name:'terminal-rooms',
    generateBundle(){
      for(const [fileName,source] of roomPackage())this.emitFile({type:'asset',fileName,source});
      if(player)for(const asset of playerAssets())this.emitFile({type:'asset',...asset});
    },
    configureServer(server){
      let files=roomPackage();
      server.middlewares.use((req,res,next)=>{
        const url=req.url?.split('?')[0]??'';
        if(!/^\/(Room|Lab|Studio)\//.test(url))return next();
        let path:string;
        try{path=decodeURIComponent(url.slice(1))}
        catch{res.writeHead(400).end();return}
        const body=files.get(path);
        if(body===undefined){res.writeHead(404).end();return}
        if(/\.mp4$/i.test(path)&&Buffer.isBuffer(body)){
          res.setHeader('Content-Type','video/mp4');
          res.setHeader('Accept-Ranges','bytes');
          const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
          if(range){
            const start=Number(range[1]),end=Math.min(Number(range[2]||body.length-1),body.length-1);
            if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+body.length}).end();return}
            res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+body.length,'Content-Length':end-start+1});
            res.end(body.subarray(start,end+1));
          }else res.end(body);
          return;
        }
        res.setHeader('Content-Type',path.endsWith('.png')?'image/png':
          path.endsWith('.json')?'application/json':'text/plain; charset=utf-8');
        res.setHeader('Cache-Control','no-store');
        res.end(body);
      });
      server.watcher.add(roomRoots);
      server.watcher.on('all',(_event,file)=>{
        if(roomRoots.some(dir=>{
          const path=relative(dir,file);
          return !path.startsWith('..')&&!isAbsolute(path);
        })){
          try{
            files=roomPackage();
            server.ws.send({type:'full-reload'});
          }catch(error){server.config.logger.error(String(error))}
        }
      });
    }
  }],
  build: {
    ...(player?{outDir:playerOut,emptyOutDir:true,copyPublicDir:false}:{}),
    rolldownOptions: {
      output:{codeSplitting:{groups:[
        {name:'three-core',test:/[/\\]three[/\\]build[/\\]three\.core\.js$/},
        {name:'three-renderer',test:/[/\\]three[/\\]build[/\\]three\.module\.js$/}
      ]}},
      input: (player?['index.html']:['index.html','library.html','print-lab.html','title/index.html']).map(path=>fileURLToPath(new URL(path,import.meta.url)))
    }
  }
  };
});
