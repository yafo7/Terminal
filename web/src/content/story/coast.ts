export interface Wish {
  place: string; title: string; resident: string; time: string; module: string;
  object: string; request: string[]; clue: string; ready: string; response: string[];
  after: string; memory: string; companion: string;
}

export const coast: readonly Wish[] = [
  {
    place:'月牙渡口', title:'隔着一片水', resident:'小满', time:'06:12', module:'tele', object:'渡船时刻牌',
    request:['我家在这个小岛上。今天去对岸的船又没来。阿青的门牙昨天掉了，她说要第一个给我看。',
      '你能把这台小电视接到她家吗？我想自己就能找她，不用等船。'],
    clue:'木牌背面有两只蜡笔小手印。旁边写着「小满 ↔ 阿青　73.2」。',
    ready:'对岸有三个频道。按木牌上的约定，把接收机调到阿青家。',
    response:['屏幕亮了。对岸的女孩咧开嘴，朝镜头挤了一下眼睛。',
      '小满也把脸凑过去。「我这颗也松了。你等着，明天再看！」'],
    after:'两个孩子正隔着海，一人画半边怪兽。',memory:'渡口频道 73.2 已常驻。',companion:'她笑的时候，那块屏幕都在晃。'
  },
  {
    place:'盐风小院', title:'窗台留给春天', resident:'岑奶奶', time:'11:40', module:'video', object:'搪瓷花盆',
    request:['孩子们都在外面上班。老头子走了几年，这架电视一直盖着布。',
      '我想学着种花。下回他们打电话，我也有自己的事可以讲。'],
    clue:'盆里没有种子，只有一枝邻居剪下的天竺葵。茎上留着两个节。',
    ready:'给奶奶找到和这枝天竺葵相配的园艺视频。',
    response:['画面里的手剪去下叶，岑奶奶把进度条往回拉了一点。「等我，我手没她快。」',
      '她把剪下的小白花插在机器人的天线上。「你也替我养一朵。」'],
    after:'窗台又多了一只空盆。奶奶已经会自己换下一集了。',memory:'园艺录像已留在小院。',companion:'我过门框的时候，你提醒我低头。'
  },
  {
    place:'听潮船坞', title:'雾里有回音', resident:'补网人', time:'16:28', module:'echo', object:'旧雾钟',
    request:['以前起雾，岸上的人会敲钟。船上的人一听，就知道哪条水道能走。',
      '今晚我得去医院陪我爱人。你能留下这段钟声，让我安心走一趟吗？'],
    clue:'磨亮的铜牌上刻着「短 · 长 · 短」。补网人试了三下，远处有人敲船舷应声。',
    ready:'把旧雾钟的三个节拍录进浮标。',
    response:['浮标把钟声送进雾里。水面上很远的地方传来一声轻轻的「当」。',
      '补网人把一串钥匙搁在窗台上。「我得走了。她说医院的饭太淡，叫我带点酱。」'],
    after:'空椅子还在岸边，浮标替它的主人值着班。',memory:'浮标已记住三拍雾钟。',companion:'我录到了最后那一下。很远，也很轻。'
  },
  {
    place:'岬角灯室', title:'回港的方向', resident:'守灯人', time:'20:06', module:'beacon', object:'港口配线板',
    request:['灯塔的主时钟停了。最后一班船离岸时，孩子们朝它挥了半天手。',
      '我还看得见船上的一点灯。能用沿岸的设备，把回港灯重新点起来吗？'],
    clue:'配线板从左到右刻着三幅小图：两个人的脸、一枝花、一口钟。线路都通向海湾。',
    ready:'按配线板上的顺序，把沿岸三处仍在线的设备接回灯室。',
    response:['先亮起渡口的小屏幕，再亮起小院的窗，最后，雾钟从水上传来。',
      '光束扫过港口。船转过船头，把两盏白灯朝岸上闪了闪。'],
    after:'回港灯按时转着。每转一圈，就从四扇窗前经过。',memory:'航道灯已恢复。',companion:'你说我以前走过这条路。再陪我走一次，好吗？'
  }
];

export type Phase = 'meet' | 'install' | 'work' | 'armed' | 'return' | 'end';
export interface Journey { chapter:number; phase:Phase; readClue:boolean; rebuilt:boolean }
export const initialJourney = ():Journey=>({chapter:0,phase:'meet',readClue:false,rebuilt:false});
export const JOURNEY_KEY='terminal-ok.coast.v1';
export function validJourney(value:unknown):value is Journey {
  if(!value || typeof value!=='object')return false;
  const s=value as Journey;
  return Number.isInteger(s.chapter)&&s.chapter>=0&&s.chapter<coast.length&&
    ['meet','install','work','armed','return','end'].includes(s.phase)&&typeof s.readClue==='boolean'&&typeof s.rebuilt==='boolean'&&
    (s.phase!=='armed'||s.chapter===3&&s.rebuilt)&&
    (!s.rebuilt||s.chapter===3)&&(s.phase!=='end'||s.chapter===3&&s.rebuilt)&&
    !(s.chapter===3&&!s.rebuilt&&['work','return'].includes(s.phase));
}

