import type { Actor, CastId } from './staging.ts';
import type { ArcId, ContactCard, TimeItem } from './state.ts';
import type { PortraitId } from './avatars.ts';

// A shot is a silent stage direction. Only DialogLine can populate the dialogue box.
export type Frame =
  | 'black' | 'room' | 'bath' | 'street' | 'cafe' | 'bar' | 'alone' | 'fall' | 'fallen'
  | 'office' | 'paint' | 'ward' | 'window' | 'together' | 'witness' | 'flat' | 'gate' | 'cell'
  | 'campus' | 'traffic' | 'collapse' | 'white';

interface Direction {
  cast?: CastId;
  sfx?: 'navi' | 'fyy' | 'sys' | 'thud' | 'phone' | 'none' | 'paper' | 'ring' | 'knock' | 'water';
  grantItem?: TimeItem['id'];
  grantCard?: ContactCard;
  setFlag?: string;
}

export interface Shot extends Direction {
  shot: Frame;
  detail?: 'sale' | 'static' | 'jade' | 'call' | 'badge' | 'reverse' | 'blank';
  temporary?: boolean;
  holdMs?: number;
  cards?: 'club' | 'pair';
}

export type Cue = DialogLine | Shot;

export interface DialogLine extends Direction {
  frame?: Frame;
  checkNote?: boolean;
  speaker: string;
  portrait?: PortraitId;
  text: string;
  choices?: {
    label: string;
    reply: DialogLine[];
    setFlag?: string;
  }[];
}

export interface HotspotDef {
  id: string;
  label: string;
  x: number;
  y: number;
  kind?: 'inspect' | 'move' | 'key' | 'talk';
  // With an actor and size, x/y and size are local to the sprite. Omit size to select the whole figure.
  actor?: Actor;
  size?: [number, number];
  requireFlag?: string;
  hideIfFlag?: string;
  lines: Cue[];
  linesWhenFlag?: { flag: string; lines: Cue[]; nextSceneId?: string };
  nextSceneId?: string;
  endOutcome?: 'whiteout';
}

export interface SceneDef {
  id: string;
  title: string;
  bg: Frame;
  cast?: CastId;
  // When present, the existing opening conversation is started by clicking a participant.
  talkTo?: Actor[];
  erosionLevel?: 0 | 1 | 2 | 3 | 4;
  introLines?: Cue[];
  hotspots?: HotspotDef[];
  autoNextSceneId?: string;
  endOutcome?: 'whiteout';
}

export interface ArcDef {
  id: ArcId;
  title: string;
  characterName: string;
  startSceneId: string;
  scenes: Record<string, SceneDef>;
  postWhiteoutNaviLines?: DialogLine[];
  onCompleteNode?: string;
}

export const STORY_ARCS: Record<ArcId, ArcDef> = {
  // =========================================================================
  // LOOP 1 · fyy 篇（作者原文 幕1 ~ 幕7，每行独立一句）
  // =========================================================================
  loop1_fyy: {
    id: 'loop1_fyy',
    title: 'LOOP 1 · fyy 篇',
    characterName: 'fyy',
    startSceneId: 'fyy_m1_room',
    onCompleteNode: 'tl_l1_fyy',
    postWhiteoutNaviLines: [
      { speaker: 'Navi', portrait: 'navi_sad', text: '居然真的....', sfx: 'navi' },
      { speaker: 'Navi', portrait: 'navi_sad', text: '毁灭了', sfx: 'navi' },
      {
        speaker: 'Navi',
        portrait: 'navi_sad',
        text: '但是我们什么都做不到呀',
        sfx: 'navi',
        choices: [
          {
            label: '为什么你刚刚一直不说话？',
            reply: [
              { speaker: 'Navi', portrait: 'navi_angry', text: '因为没有fyy的联系方式！', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_angry', text: '虽然联系上了她，但是没有联系方式，我们无法直接的和她交流', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '这样我们什么也做不到，也许我们可以尝试', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '用另一个视角去经历这七天', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '看来这就是世界毁灭的最后七天了', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_happy', text: '还记得Sakura吗？联谊会上的那个家伙', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_happy', text: '我们应该有他的信息吧，去NotE看看。', sfx: 'navi' },
            ],
          },
        ],
      },
    ],
    scenes: {
      fyy_m1_room: {
        id: 'fyy_m1_room',
        title: '幕1 · 出租屋',
        bg: 'room',
        introLines: [
          { speaker: 'fyy', portrait: 'fyy_panic', frame: 'black', text: '救命...', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '啊！！！', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_panic', frame: 'room', cast: 'morning', text: '又是这种梦，怎么回事...', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_normal', text: '该起床了', sfx: 'fyy' },
          { speaker: '画外音', frame: 'room', cast: 'call', text: '铃铃铃...', sfx: 'ring' },
          { speaker: 'Mako', portrait: 'mako', text: '喂！fyy，还没醒嘛？', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '有位买家看上了你的画，要出三千买下来呢', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '快来谈谈吧，我约他在我们常去的那个酒馆', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '对，西南门外面那个。', sfx: 'navi' },
        ],
        hotspots: [
          {
            id: 'hs_desk',
            label: '书桌',
            x: 34, y: 60, size: [27, 39],
            lines: [{ speaker: 'fyy', portrait: 'fyy_normal', text: '学习的地方', sfx: 'fyy' }],
          },
          {
            id: 'hs_easel',
            label: '画架',
            x: 54, y: 60, size: [10, 44],
            lines: [{ speaker: 'fyy', portrait: 'fyy_normal', text: '画画的地方', sfx: 'fyy' }],
          },
          {
            id: 'hs_wardrobe',
            label: '衣柜',
            x: 67, y: 58, size: [15, 51],
            lines: [{ speaker: 'fyy', portrait: 'fyy_normal', text: '先去卫生间洗漱下吧', sfx: 'fyy' }],
            linesWhenFlag: {
              flag: 'fyy_washed',
              lines: [{ shot: 'room', cast: 'ready', temporary: true, setFlag: 'fyy_dressed', sfx: 'paper' }],
            },
          },
          {
            id: 'hs_bath_door',
            label: '卫生间',
            x: 82, y: 60, size: [10, 47],
            kind: 'move',
            lines: [],
            nextSceneId: 'fyy_m1_bath',
          },
          {
            id: 'hs_front_door',
            label: '大门',
            x: 94, y: 60, size: [11, 48],
            kind: 'move',
            lines: [{ speaker: 'fyy', portrait: 'fyy_normal', text: '还是收拾好了再出去吧。', sfx: 'fyy' }],
            linesWhenFlag: {
              flag: 'fyy_dressed',
              lines: [],
              nextSceneId: 'fyy_m2_alley',
            },
          },
        ],
      },

      fyy_m1_bath: {
        id: 'fyy_m1_bath',
        title: '幕1 · 卫生间',
        bg: 'bath',
        hotspots: [
          {
            id: 'hs_mirror',
            label: '镜子',
            x: 44.7, y: 31.5, size: [17.5, 31],
            lines: [{ shot: 'bath', cast: 'reflection', temporary: true }],
          },
          {
            id: 'hs_sink',
            label: '洗漱台',
            x: 44.7, y: 61, size: [20, 25],
            kind: 'key',
            lines: [{ shot: 'bath', cast: 'washing', temporary: true, setFlag: 'fyy_washed', sfx: 'water' }],
          },
          {
            id: 'hs_shower',
            label: '淋浴头',
            x: 89, y: 42, size: [15, 71],
            lines: [{ speaker: 'fyy', portrait: 'fyy_normal', text: '时间不够，还是不洗澡了吧', sfx: 'fyy' }],
          },
          {
            id: 'hs_back_room',
            label: '返回房间',
            x: 14, y: 54, size: [23, 83],
            kind: 'move',
            lines: [],
            nextSceneId: 'fyy_m1_room',
          },
        ],
      },

      fyy_m2_alley: {
        id: 'fyy_m2_alley',
        title: '幕2 · 巷道',
        bg: 'street',
        hotspots: [
          {
            id: 'hs_leave_alley',
            label: '离开巷道',
            x: 86, y: 60, size: [28, 79],
            kind: 'move',
            lines: [],
            nextSceneId: 'fyy_m3_cafe',
          },
        ],
      },

      fyy_m3_cafe: {
        id: 'fyy_m3_cafe',
        title: '幕3 · 咖啡厅',
        bg: 'cafe',
        cast: 'cafe', talkTo: ['mako', 'tian'],
        introLines: [
          { speaker: 'Mako', portrait: 'mako', text: 'fyy你来了！', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '这位是田女士，她对你的画非常感兴趣。', sfx: 'navi' },
          { speaker: '田女士', portrait: 'ms_tian', text: '你好！', sfx: 'sys' },
          { speaker: 'fyy', portrait: 'fyy_normal', text: '你好你好！', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_normal', text: '在不断循环的梦境中，世界成了模拟失败的虚幻。', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_normal', text: '原本真实的触感，亲切的肌肤，都成为一片跳动的词海；', sfx: 'fyy' },
          { shot: 'cafe', detail: 'sale', sfx: 'paper' },
          { speaker: 'Mako', portrait: 'mako', cast: 'invite', text: '来都来了', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '今晚上这里有联谊会，来参加一下嘛', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '看看你都多大了还没谈过恋爱。', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako', text: '天天只顾着画画', sfx: 'navi' },
          { speaker: 'fyy', portrait: 'fyy_normal', text: 'emmm....', sfx: 'fyy' },
        ],
        autoNextSceneId: 'fyy_m3_bar',
      },

      fyy_m3_bar: {
        id: 'fyy_m3_bar',
        title: '幕3 · 酒馆',
        bg: 'bar',
        cast: 'deal', talkTo: ['deal'],
        introLines: [{ speaker: 'Mako', portrait: 'mako', text: '来抽张牌，一会要用的神秘道具', sfx: 'navi' }],
        hotspots: [
          {
            id: 'hs_cards',
            hideIfFlag: 'cards_paired',
            label: '抽一张牌',
            actor: 'deal', x: 38.5, y: 66, size: [34, 25],
            kind: 'key',
            lines: [
              { shot: 'bar', cards: 'club', sfx: 'paper' },
              { speaker: '主持人', cast: 'empty', text: '欢迎大家参加这次联谊会，接下来我们将把参加的同学们' },
              { speaker: '主持人', text: '两两组队！' },
              { speaker: '主持人', text: '再每组之间做游戏。' },
              { speaker: '主持人', text: '梅花与方片一组，黑桃与红桃一组' },
              { shot: 'bar', cast: 'four', cards: 'pair', sfx: 'paper', setFlag: 'cards_paired' },
            ],
          },
          {
            id: 'hs_sakura',
            kind: 'talk', actor: 'sakura', label: 'Sakura',
            requireFlag: 'cards_paired',
            x: 50, y: 50,
            lines: [
              { speaker: 'Sakura', portrait: 'sakura', text: '你也是四号吗？', sfx: 'sys' },
              { speaker: 'fyy', portrait: 'fyy_normal', text: '是的', sfx: 'fyy' },
              {
                speaker: 'Sakura',
                portrait: 'sakura',
                cast: 'give',
                text: '你好，我在这附近一家公司做程序员。',
                grantItem: 'sakura_card',
                grantCard: {
                  id: 'sakura',
                  name: 'Sakura',
                  role: '程序员',
                  code: '11098',
                  avatar: 'sakura',
                  unlocked: true,
                },
                sfx: 'phone',
              },
            ],
            nextSceneId: 'fyy_m4_alley_night',
          },
        ],
      },

      fyy_m4_alley_night: {
        id: 'fyy_m4_alley_night',
        title: '幕4 · 巷道',
        bg: 'alone',
        erosionLevel: 1,
        introLines: [
          { shot: 'alone', holdMs: 1350 },
          { shot: 'fall', holdMs: 720 },
          { speaker: 'fyy（心声）', portrait: 'fyy_panic', frame: 'fallen', text: '....', sfx: 'thud' },
          { speaker: 'fyy（心声）', portrait: 'fyy_distant', text: '这，为什么？', sfx: 'fyy' },
        ],
        hotspots: [
          {
            id: 'hs_worker',
            label: '查看倒下的工人',
            x: 67, y: 81, size: [39, 24],
            kind: 'key',
            lines: [{ shot: 'fallen', detail: 'static' }],
            nextSceneId: 'fyy_m5_police',
          },
        ],
      },

      fyy_m5_police: {
        id: 'fyy_m5_police',
        title: '幕5 · 派出所',
        bg: 'office', cast: 'interview', talkTo: ['gfish'],
        introLines: [
          { speaker: 'Gfish', portrait: 'gfish', text: '没什么问题，你可以回去了', sfx: 'sys' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '警官，这件事和案件无关，但是我认为非常关键', sfx: 'fyy' },
          { speaker: 'Gfish', portrait: 'gfish', text: '请讲', sfx: 'sys' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '那个工人，不，死者', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '他的手还有脚上的伤，我叫它侵蚀', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '我最近的梦，一直出现，它能做到让一切东西消失', sfx: 'fyy' },
          { speaker: 'fyy', portrait: 'fyy_panic', text: '这太奇怪了，居然和梦一模一样', sfx: 'fyy' },
          { speaker: 'Gfish', portrait: 'gfish', text: '具体细节，需要等进一步调查', sfx: 'sys' },
          { speaker: 'Gfish', portrait: 'gfish', text: '现在我们也不知道究竟发生了什么', sfx: 'sys' },
          { speaker: 'Gfish', portrait: 'gfish', text: '您的这些话，我会记下来的。', sfx: 'sys' },
          { speaker: 'Gfish', portrait: 'gfish', text: '至于问询已经结束，您可以离开了', sfx: 'sys' },
          {
            speaker: 'Gfish',
            portrait: 'gfish',
            text: '哦对了，这是我的联系方式',
            grantCard: {
              id: 'gfish',
              name: 'Gfish',
              role: '警察',
              code: '83314',
              avatar: 'gfish',
              unlocked: true,
            },
            sfx: 'phone',
          },
        ],
        autoNextSceneId: 'fyy_cg_d1',
      },

      fyy_cg_d1: {
        id: 'fyy_cg_d1',
        title: '初步毁灭',
        bg: 'campus',
        erosionLevel: 1,
        introLines: [{ shot: 'campus' }],
        autoNextSceneId: 'fyy_m6_mad',
      },

      fyy_m6_mad: {
        id: 'fyy_m6_mad',
        title: '幕6 · 出租屋',
        bg: 'paint',
        erosionLevel: 2,
        hotspots: [
          {
            id: 'hs_mad_easel',
            label: '画架',
            x: 52, y: 57, size: [16, 50],
            kind: 'key',
            lines: [{ speaker: 'fyy', portrait: 'fyy_distant', text: '也许是这样.....', sfx: 'fyy' }],
            nextSceneId: 'fyy_cg_d2',
          },
        ],
      },

      fyy_cg_d2: {
        id: 'fyy_cg_d2',
        title: '进一步毁灭',
        bg: 'traffic',
        erosionLevel: 2,
        introLines: [{ shot: 'traffic' }],
        autoNextSceneId: 'fyy_m7_sanatorium',
      },

      fyy_m7_sanatorium: {
        id: 'fyy_m7_sanatorium',
        title: '幕7 · 疗养院',
        bg: 'ward', cast: 'bedside', talkTo: ['tears'],
        erosionLevel: 3,
        introLines: [
          { speaker: 'Mako', portrait: 'mako_crying', text: '不知道你到底经历了什么呀', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako_crying', text: '你的梦，真的发生了', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako_crying', text: '现在全市都乱了，大家既不上班，也不上学', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako_crying', text: '难道世界末日真的要来了吗？', sfx: 'navi' },
          {
            speaker: 'Mako',
            portrait: 'mako_crying',
            text: '你说的侵蚀......',
            sfx: 'navi',
          },
          { shot: 'ward', detail: 'jade', grantItem: 'mako_jade', sfx: 'phone' },
          { speaker: 'Mako', portrait: 'mako_crying', frame: 'window', cast: 'window', text: '疗养院一楼的大门也被侵蚀了，大家都没法出去', sfx: 'navi' },
          { speaker: 'Mako', portrait: 'mako_crying', text: '出去也没有什么用啊，反正都是一样', sfx: 'navi' },
        ],
        hotspots: [
          {
            id: 'hs_blank_canvas',
            label: '画架',
            x: 91, y: 49, size: [14, 32],
            kind: 'key',
            lines: [{ shot: 'window', detail: 'blank' }],
            nextSceneId: 'fyy_cg_d3',
          },
        ],
      },

      fyy_cg_d3: {
        id: 'fyy_cg_d3',
        title: '开始崩塌',
        bg: 'collapse',
        erosionLevel: 3,
        introLines: [{ shot: 'collapse' }],
        autoNextSceneId: 'fyy_cg_d4',
      },

      fyy_cg_d4: {
        id: 'fyy_cg_d4',
        title: '彻底毁灭',
        bg: 'white',
        erosionLevel: 4,
        introLines: [{ shot: 'white' }],
        endOutcome: 'whiteout',
      },
    },
  },

  // =========================================================================
  // LOOP 1 · Sakura 篇（作者原文 幕1 ~ 幕5，每行独立一句）
  // =========================================================================
  loop1_sakura: {
    id: 'loop1_sakura',
    title: 'LOOP 1 · Sakura 篇',
    characterName: 'Sakura',
    startSceneId: 'sak_m1_bar',
    onCompleteNode: 'tl_l1_sakura',
    scenes: {
      sak_m1_bar: {
        id: 'sak_m1_bar',
        title: '幕1 · 酒馆',
        bg: 'bar',
        introLines: [
          {
            speaker: 'Navi',
            portrait: 'navi_happy',
            text: 'Hey！可以听到我吗？',
            sfx: 'navi',
            choices: [
              {
                label: '谁在说话！？',
                reply: [
                  { speaker: 'Sakura', portrait: 'sakura_shocked', text: '谁在说话？！', sfx: 'sys' },
                  { speaker: 'Navi', portrait: 'navi_happy', text: 'ohmygod，看来成功了。', sfx: 'navi' },
                  { speaker: 'Navi', portrait: 'navi_normal', text: '听好了Sakura，我是上帝', sfx: 'navi' },
                  { speaker: 'Navi', portrait: 'navi_normal', text: '你会很惊讶，但这只是众多事实的其中一个', sfx: 'navi' },
                  { speaker: 'Navi', portrait: 'navi_normal', text: '接下来你会认识一个叫fyy的女生，记得发名片给她', sfx: 'navi' },
                  { speaker: 'Sakura', portrait: 'sakura_shocked', text: '上帝？', sfx: 'sys' },
                  { speaker: 'Sakura', portrait: 'sakura', text: '虽然但是，联谊会发名片也太蠢了吧！', sfx: 'sys' },
                  { speaker: 'Navi', portrait: 'navi_normal', text: '别管了，记得照做', cast: 'reverse', sfx: 'navi' },
                ],
              },
            ],
          },
        ],
        hotspots: [
          {
            id: 'hs_table4', actor: 'fyy',
            label: '4 号桌',
            x: 50, y: 50,
            kind: 'key',
            lines: [{ shot: 'bar', cards: 'pair', sfx: 'paper' }, { shot: 'bar', detail: 'reverse' }],
            nextSceneId: 'sak_m1_alley',
          },
        ],
      },

      sak_m1_alley: {
        id: 'sak_m1_alley',
        title: '幕1 · 巷道',
        bg: 'together',
        erosionLevel: 1,
        hotspots: [
          {
            id: 'hs_next_police',
            label: '继续',
            x: 85, y: 64, size: [30, 71],
            kind: 'move',
            lines: [{ shot: 'fall', holdMs: 720 }, { shot: 'witness', detail: 'static', sfx: 'thud' }],
            nextSceneId: 'sak_m2_police',
          },
        ],
      },

      sak_m2_police: {
        id: 'sak_m2_police',
        title: '幕2 · 警察局',
        bg: 'office', cast: 'interview',
        hotspots: [
          {
            id: 'hs_leave_police', actor: 'gfish',
            label: '结束问询',
            x: 50, y: 50,
            kind: 'move',
            lines: [],
            nextSceneId: 'sak_m3_home',
          },
        ],
      },

      sak_m3_home: {
        id: 'sak_m3_home',
        title: '幕3 · Sakura 家中',
        bg: 'flat', cast: 'startled', talkTo: ['surprise'],
        introLines: [
          { speaker: 'Sakura', portrait: 'sakura_shocked', text: '什么！？', sfx: 'sys' },
          { speaker: 'Sakura', portrait: 'sakura_shocked', text: '你要我辞职？？？', sfx: 'sys' },
          { speaker: 'Sakura', portrait: 'sakura', text: '就因为你是上帝吗？', sfx: 'sys' },
          { speaker: 'Navi', portrait: 'navi_happy', text: '世界毁灭了，你还要工作干嘛啊？', cast: 'talk', sfx: 'navi' },
          { speaker: 'Navi', portrait: 'navi_happy', text: '牛马之魂吗？', sfx: 'navi' },
          {
            speaker: 'Navi',
            portrait: 'navi_normal',
            text: '我们应该从哪里调查起呢？',
            sfx: 'navi',
            choices: [
              {
                label: 'Sakura有认识什么科学家朋友吗？',
                reply: [
                  { speaker: 'Sakura', portrait: 'sakura', text: '很显然，并没有。', sfx: 'sys' },
                ],
              },
              {
                label: '我们应该去找fyy问些问题',
                reply: [],
              },
            ],
          },
          { speaker: 'Navi', portrait: 'navi_normal', text: '既然这样，我们需要你去找fyy', sfx: 'navi' },
          { speaker: 'Sakura', portrait: 'sakura', text: '她在哪呢？', sfx: 'sys' },
          { speaker: 'Navi', portrait: 'navi_normal', text: '现在这个时间...', sfx: 'navi' },
          {
            speaker: 'Navi',
            portrait: 'navi_normal',
            text: '你去看看NotE，这个时间她在哪里呢？',
            sfx: 'navi',
            checkNote: true,
            choices: [{ label: '现在她在家呢', reply: [] }],
          },
        ],
        autoNextSceneId: 'sak_m4_door',
      },

      sak_m4_door: {
        id: 'sak_m4_door',
        title: '幕4 · fyy 的房门前',
        bg: 'gate',
        erosionLevel: 1,
        hotspots: [
          {
            id: 'hs_knock',
            label: '敲门',
            x: 50, y: 54, size: [43, 76],
            kind: 'key',
            hideIfFlag: 'sak_knocked',
            lines: [
              { shot: 'gate', sfx: 'knock', holdMs: 840 },
              { shot: 'gate', detail: 'call', sfx: 'ring' },
              { speaker: 'Navi', portrait: 'navi_normal', cast: 'detained', text: 'hey！！！', sfx: 'thud' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '我们不是有警官的联系方式吗？', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '也许？', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_normal', text: '喂！Sakura，快抢下他的警徽！', sfx: 'navi' },
              { speaker: 'Sakura', portrait: 'sakura_shocked', text: '真的假的？', sfx: 'sys' },
              { speaker: 'Sakura', portrait: 'sakura_shocked', text: '你想我坐牢吗？', sfx: 'sys' },
              { speaker: 'Navi', portrait: 'navi_happy', text: '快点！', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_happy', text: '坐牢？世界毁灭之前官司都打不完了。', sfx: 'navi' },
              { speaker: 'Navi', portrait: 'navi_happy', text: '快点快点！', setFlag: 'sak_knocked', sfx: 'navi' },
            ],
          },
          {
            id: 'hs_grab_badge',
            label: '扯下警徽',
            actor: 'arrest', x: 79.5, y: 84, size: [17, 18],
            kind: 'key',
            requireFlag: 'sak_knocked',
            lines: [{ shot: 'gate', detail: 'badge', cast: 'empty', grantItem: 'gfish_badge', sfx: 'thud' }],
            nextSceneId: 'sak_m5_detention',
          },
        ],
      },

      sak_m5_detention: {
        id: 'sak_m5_detention',
        title: '幕5 · 看守所',
        bg: 'cell',
        erosionLevel: 3,
        introLines: [
          { speaker: 'Sakura', portrait: 'sakura', text: '再也不信你了...', sfx: 'sys' },
          { speaker: 'Navi', portrait: 'navi_sad', text: '没事的，到时候我们会回来救你。', sfx: 'navi' },
        ],
        endOutcome: 'whiteout',
      },
    },
  },
};
