import {assetRoot} from './asset-root.ts';
import {type Asset,two} from './catalog.ts';
import {playableShot,root,sceneKind,sceneTags,setNumber,shots} from './shots.ts';

// Library order is independent of the numbered cameras and the Blender sets.
export type SceneEntry=Asset & {
  shot:number|null;
  href:string;
  thumbnail:string;
  favoriteKey:string;
};
export const sceneLink=(n:number)=>'./index.html?preview=1#'+two(n);
const cameras:SceneEntry[]=shots.map((name,shot)=>({
  name,shot,id:'S-'+two(shot+1),scenes:[shot+1],category:sceneKind(shot),tags:sceneTags(shot+1),
  href:sceneLink(shot+1),thumbnail:root(shot)+'thumb.webp',
  // Existing stars follow the physical set, even when its display number changes.
  favoriteKey:'S-'+two(setNumber(shot))
}));
const cats:SceneEntry={
  name:'猫猫房间',shot:null,id:'S-17',scenes:[],category:'可交互场景',
  tags:'Room cat cats cat-room ASCII 2D 俯视 字符 颜文字 猫咪',
  href:'./index.html?preview=cats',thumbnail:assetRoot+'cat-room-thumb.webp',favoriteKey:'S-cats'
};
export const sceneLibrary=[
  ...cameras.filter((_,i)=>playableShot(i)),
  cats,
  ...cameras.filter((_,i)=>!playableShot(i))
];
