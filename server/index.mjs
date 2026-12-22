import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRooms } from './rooms.mjs';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.woff2':'font/woff2','.gif':'image/gif','.pbf':'application/x-protobuf'};
export function createGameServer(){
  const server=createServer(async(req,res)=>{
    if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    try{
      const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!file.startsWith(root.endsWith(sep)?root:root+sep)){res.writeHead(403);res.end();return;}
      const info=await stat(file);if(!info.isFile())throw new Error('Not a file');
      res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Content-Length':info.size,'X-Content-Type-Options':'nosniff','Cache-Control':pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});
      if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  const multiplayer=attachRooms(server);
  return {server,multiplayer};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.env.MONAD_CONTRACT ??= "0x86aceBc81880B4Ff0eBe0584943db87FeFd8d324";
  process.env.VEHICLE_GARAGE_CONTRACT ??= "0x9a0f0473027e7852558dde80cba5b2531d183f00";
  process.env.MONAD_RPC_URL ??= "https://testnet-rpc.monad.xyz";
  const {server,multiplayer}=createGameServer();
  const port=Number(process.env.PORT||3000);
  server.listen(port,'0.0.0.0',()=>console.log(`OpenWorld: http://localhost:${port}`));
  const stop=()=>{multiplayer.close();server.close(()=>process.exit(0));};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
}
