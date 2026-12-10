using UnityEditor;
using UnityEditor.Events;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    // Story_Desktop: module icons, draggable desktop files + Trash Bin, Okb's Drawer folder,
    // full-screen pure-black Terminal overlay, InterNet messenger, Seeing video-call POV window,
    // Harness world-rules panel, and Wishes board.
    public static partial class ExampleSceneBuilder
    {
        static Text Label(Transform parent, string name, float x, float y, float w, float h, int size, string color, TextAnchor anchor = TextAnchor.UpperLeft)
        {
            var t = Text(name, parent, new Vector2(x, y), new Vector2(w, h), "", size, Hex(color));
            t.alignment = anchor; t.supportRichText = false;
            return t;
        }
        static Image Sprite(Transform parent, string name, float x, float y, float w, float h, Sprite sprite, bool aspect = true)
        {
            var i = Image(name, parent, new Vector2(x, y), new Vector2(w, h), Color.white);
            i.sprite = sprite; i.preserveAspect = aspect; return i;
        }

        static void DesktopScene()
        {
            var cam = Camera(Hex("5E8073"));
            var canvas = Canvas(cam);
            var shell = canvas.gameObject.AddComponent<DesktopShell>();
            shell.view = cam;
            shell.glyphs = StoryArt.GlyphAsset;
            var audio = canvas.gameObject.AddComponent<AudioSource>(); audio.playOnAwake = false;
            shell.sound = audio;

            var desk = Rect("Desk", canvas, Vector2.zero, Vector2.zero); Stretch(desk);
            shell.desk = desk.gameObject.AddComponent<CanvasGroup>();
            var wall = Stamp(desk, "Wallpaper", 0, 0, 10, 10, "Estuary"); wall.preserveAspect = false; Stretch(wall.rectTransform); wall.raycastTarget = true;
            shell.wallpaper = wall;
            shell.clouds = new RectTransform[3];
            for (int i = 0; i < 3; i++) {
                var c = Sprite(desk, "Cloud " + i, 200 + i * 520, 70 + i * 46, 260 - i * 40, 70 - i * 10, S("Fog"), false);
                c.color = new Color(.97f, .93f, .82f, .55f); c.raycastTarget = true;
                c.gameObject.AddComponent<DesktopCloud>();
                shell.clouds[i] = c.rectTransform;
            }

            // Left column: clickable & draggable app icons (one per module + Drawer folder).
            string[] marks = { "", "MarkInternet", "MarkSeeing", "MarkHarness", "MarkBoard", "MarkDrawer" };
            shell.apps = new[] { "terminal", "internet", "seeing", "harness", "wishes", "drawer" };
            shell.icons = new RectTransform[6]; shell.badges = new Image[6];
            for (int i = 0; i < 6; i++) {
                var tile = Block(desk, shell.apps[i] + " icon", 30, 28 + i * 96, 80, 80, "E3DDC3");
                Block(tile.transform, "Lip", 0, 74, 80, 6, "B5BCA3");
                var inset = Block(tile.transform, "Inset", 9, 7, 62, 58, "496C60");
                Sprite(inset.transform, "Mark", 7, 9, 48, 40, i == 0 ? Plate("MarkConsole") : S(marks[i]));
                tile.raycastTarget = true;
                var drag = tile.gameObject.AddComponent<DesktopAppDrag>();
                drag.shell = shell; drag.appId = shell.apps[i];
                var badge = Sprite(tile.transform, "Badge", 64, -6, 20, 20, S("Dot")); badge.enabled = false;
                shell.icons[i] = Middle(tile.rectTransform); shell.badges[i] = badge;
            }

            // Desktop files (right-side workspace: junk cache, wishes parcel, theme swatch, note, wish keepsakes) + Trash Bin.
            var filesLayer = Rect("DesktopFiles", desk, Vector2.zero, Vector2.zero); Stretch(filesLayer);
            var trashTile = Block(filesLayer, "Trash Bin", 0, 0, 76, 76, "E3DDC3");
            trashTile.rectTransform.anchorMin = trashTile.rectTransform.anchorMax = new Vector2(1, 0);
            trashTile.rectTransform.pivot = new Vector2(.5f, .5f);
            trashTile.rectTransform.anchoredPosition = new Vector2(-68, 134);
            trashTile.raycastTarget = true;
            var trashInset = Block(trashTile.transform, "Inset", 8, 7, 60, 58, "496C60");
            var trashArt = Sprite(trashInset.transform, "Art", 8, 6, 44, 46, S("TrashEmpty"));
            var trash = trashTile.gameObject.AddComponent<DesktopTrash>();
            trash.shell = shell; trash.binArt = trashArt; trash.rim = trashTile;
            trash.emptySprite = S("TrashEmpty"); trash.fullSprite = S("TrashFull"); trash.sound = audio;

            var fileManager = filesLayer.gameObject.AddComponent<DesktopFileManager>();
            DesktopFile MakeFile(string name, string id, string kind, Vector2 topRightOffset, Sprite icon, Sprite preview = null, int wish = 0)
            {
                var card = Block(filesLayer, name, 0, 0, 70, 70, "EFE9D2");
                card.rectTransform.anchorMin = card.rectTransform.anchorMax = new Vector2(1, 1);
                card.rectTransform.pivot = new Vector2(.5f, .5f);
                card.rectTransform.anchoredPosition = topRightOffset;
                card.raycastTarget = true;
                var sh = card.gameObject.AddComponent<Shadow>(); sh.effectColor = new Color(.12f, .2f, .18f, .25f); sh.effectDistance = new Vector2(3, -3);
                Sprite(card.transform, "Icon", 11, 10, 48, 50, icon);
                var pop = card.gameObject.AddComponent<UIPop>(); pop.fade = false;
                var f = card.gameObject.AddComponent<DesktopFile>();
                f.id = id; f.kind = kind; f.wishIndex = wish; f.previewSprite = preview; f.shell = shell;
                return f;
            }
            fileManager.files = new[] {
                MakeFile("Junk 1", "junk1", "junk", new Vector2(-68, -162), S("FileJunk")),
                MakeFile("Junk 2", "junk2", "junk", new Vector2(-68, -246), S("FileJunk")),
                MakeFile("Junk 3", "junk3", "junk", new Vector2(-152, -162), S("FileJunk")),
                MakeFile("Wishes Parcel", "parcel", "parcel", new Vector2(-68, -330), S("FileParcel")),
                MakeFile("Theme Swatch", "theme", "theme", new Vector2(-152, -246), S("FileTheme")),
                MakeFile("Note File", "note", "note", new Vector2(-152, -330), S("FileNote"), S("Glyph_drawing")),
                MakeFile("Keepsake 1", "keep1", "keepsake", new Vector2(-68, -424), S("Pot5"), S("Pot5"), 1),
                MakeFile("Keepsake 2", "keep2", "keepsake", new Vector2(-152, -424), S("Glyph_mirror"), S("Glyph_mirror"), 2),
                MakeFile("Keepsake 3", "keep3", "keepsake", new Vector2(-68, -508), S("Keys"), S("Keys"), 3),
                MakeFile("Keepsake 4", "keep4", "keepsake", new Vector2(-152, -508), S("Swing"), S("Swing"), 4),
                MakeFile("Keepsake 5", "keep5", "keepsake", new Vector2(-68, -592), S("PotBlue"), S("PotBlue"), 5),
            };

            // Okb, top right (click to poke!), and your cursor face, bottom right.
            var okb = Rect("Okb", desk, Vector2.zero, new Vector2(84, 84));
            okb.anchorMin = okb.anchorMax = new Vector2(1, 1);
            okb.pivot = new Vector2(.5f, .5f);
            okb.anchoredPosition = new Vector2(-68, -64);
            var okbPop = okb.gameObject.AddComponent<UIPop>(); okbPop.fade = false; okbPop.from = 1.15f;
            shell.okb = okb;
            shell.okbFace = Sprite(okb, "Face", 0, 0, 84, 84, S("OkbFace"), false); shell.okbFace.raycastTarget = true;
            UnityEventTools.AddPersistentListener(Button(shell.okbFace).onClick, shell.PokeOkb);
            shell.eyeLeft = Sprite(okb, "Eye L", 24.5f, 31.5f, 7, 10.5f, S("OkbEye"), false); Middle(shell.eyeLeft.rectTransform);
            shell.eyeRight = Sprite(okb, "Eye R", 52.5f, 31.5f, 7, 10.5f, S("OkbEye"), false); Middle(shell.eyeRight.rectTransform);
            shell.mouth = Sprite(okb, "Mouth", 31.5f, 49, 21, 10.5f, S("OkbMouthIdle"), false);
            shell.mouthIdle = S("OkbMouthIdle"); shell.mouthHappy = S("OkbMouthHappy"); shell.mouthOpen = S("OkbMouthOpen");
            shell.okbToastFace = S("FaceOkb");
            shell.flower = Sprite(okb, "Flower", 64, -10, 25, 25, S("OkbFlower"), false);
            var you = Block(desk, "You", 0, 0, 58, 58, "1E2B28");
            you.rectTransform.anchorMin = you.rectTransform.anchorMax = new Vector2(1, 0);
            you.rectTransform.pivot = new Vector2(1, 0);
            you.rectTransform.anchoredPosition = new Vector2(-26, 24);
            shell.cursorBlock = Block(you.transform, "Cursor", 24, 15, 11, 28, "35E05A");

            var windows = Rect("Windows", desk, Vector2.zero, Vector2.zero); Stretch(windows);

            // 1. InterNet (Telegram-like messenger with Okb + friends, video-call button, stickers & choice bar).
            var net = Window(shell, windows, "internet", 780, 560, new Vector2(-240, 20), S("MarkInternet"), out var nBody);
            var messenger = canvas.gameObject.AddComponent<Messenger>();
            messenger.shell = shell; messenger.glyphs = StoryArt.GlyphAsset;
            float nw = 764, nh = 506, left = 224;
            Block(nBody, "Friends", 0, 0, left, nh, "E9E3CF");
            messenger.contactList = Rect("List", nBody, new Vector2(0, 0), new Vector2(left, nh));
            var rowT = Block(messenger.contactList, "Row", 6, 8, left - 12, 58, "F3EFE2");
            Button(rowT);
            Sprite(rowT.transform, "Face", 8, 9, 40, 40, null);
            Label(rowT.transform, "Name", 56, 6, 140, 24, 19, "2F4A45");
            Label(rowT.transform, "Preview", 56, 31, 140, 22, 15, "7F8E88");
            Sprite(rowT.transform, "Unread", left - 32, 8, 12, 12, S("Dot"));
            messenger.contactTemplate = rowT.rectTransform;
            var header = Block(nBody, "Header", left + 4, 0, nw - left - 4, 54, "F3EFE2");
            messenger.headerFace = Sprite(header.transform, "Face", 10, 7, 40, 40, null);
            messenger.headerName = Label(header.transform, "Name", 60, 13, 300, 30, 21, "2F4A45");
            var call = Block(header.transform, "Video", nw - left - 68, 7, 52, 40, "8CD4BE");
            Middle(call.rectTransform);
            Sprite(call.transform, "Camera", 10, 5, 32, 30, S("Glyph_camera"));
            messenger.callButton = Button(call);
            var viewport = Rect("Viewport", nBody, new Vector2(left + 4, 58), new Vector2(nw - left - 4, nh - 58 - 54));
            viewport.gameObject.AddComponent<RectMask2D>();
            var vbg = Image("Paper", viewport, Vector2.zero, Vector2.zero, Hex("DCE6DA")); Stretch(vbg.rectTransform);
            var content = Rect("Content", viewport, Vector2.zero, new Vector2(0, 10)); content.anchorMax = new Vector2(1, 1); content.sizeDelta = new Vector2(0, 10);
            messenger.viewport = viewport; messenger.content = content;
            RectTransform BubbleTemplate(string name, string color)
            {
                var b = Image(name, content, Vector2.zero, new Vector2(200, 40), Hex(color));
                b.sprite = S("Bubble9"); b.type = UnityEngine.UI.Image.Type.Sliced;
                var tx = Label(b.transform, "Text", 0, 0, 10, 10, 19, "2F4A45"); Stretch(tx.rectTransform, 14, 9, 14, 9);
                tx.horizontalOverflow = HorizontalWrapMode.Wrap; tx.verticalOverflow = VerticalWrapMode.Overflow;
                return b.rectTransform;
            }
            messenger.theirsTemplate = BubbleTemplate("Theirs", "FBF7EA");
            messenger.mineTemplate = BubbleTemplate("Mine", "C9E7BE");
            var photo = Block(content, "Photo", 0, 0, 196, 146, "FBF7EA");
            Block(photo.transform, "Backdrop", 8, 8, 180, 130, "2B423D");
            Sprite(photo.transform, "Picture", 12, 12, 172, 122, null);
            messenger.photoTemplate = photo.rectTransform;
            var sys = Rect("System", content, Vector2.zero, new Vector2(300, 26));
            Label(sys, "Text", 0, 0, 10, 10, 15, "7F8E88", TextAnchor.MiddleCenter).rectTransform.anchorMax = Vector2.one;
            Stretch((RectTransform)sys.Find("Text"));
            messenger.systemTemplate = sys;
            var typing = Image("Typing", content, Vector2.zero, new Vector2(72, 36), Hex("FBF7EA"));
            typing.sprite = S("Bubble9"); typing.type = UnityEngine.UI.Image.Type.Sliced;
            for (int i = 0; i < 3; i++) Block(typing.transform, "Dot " + i, 16 + i * 16, 14, 8, 8, "899792");
            messenger.typing = typing.rectTransform;

            // Sticker bar & interactive choice bar (shown when Okb asks a question while on the desktop).
            var stickers = Block(nBody, "Stickers", left + 4, nh - 52, nw - left - 4, 52, "E9E3CF");
            messenger.stickerBar = stickers.gameObject;
            messenger.stickers = new Button[3];
            for (int i = 0; i < 3; i++) {
                var s = Block(stickers.transform, "Sticker " + i, 12 + i * 56, 6, 46, 40, "F3EFE2");
                Sprite(s.transform, "Glyph", 7, 4, 32, 32, S("Glyph_" + messenger.stickerGlyphs[i]));
                messenger.stickers[i] = Button(s);
            }
            var choiceBar = Block(nBody, "Choices", left + 4, nh - 52, nw - left - 4, 52, "E1E8D5");
            messenger.choiceBar = choiceBar.gameObject;
            messenger.choiceButtons = new Button[3];
            messenger.choiceLabels = new Text[3];
            for (int i = 0; i < 3; i++) {
                var cb = Block(choiceBar.transform, "Choice " + i, 12 + i * 172, 7, 162, 38, "9EDCCB");
                messenger.choiceLabels[i] = Label(cb.transform, "Label", 0, 0, 162, 38, 18, "1E2B28", TextAnchor.MiddleCenter);
                Stretch(messenger.choiceLabels[i].rectTransform, 6, 2, 6, 2);
                messenger.choiceButtons[i] = Button(cb);
            }
            choiceBar.gameObject.SetActive(false);

            messenger.faceIds = new[] { "okb", "cat", "grandma", "xiaoman", "zhou", "tree", "aiyan", "dot" };
            messenger.faceSprites = new[] { S("FaceOkb"), Plate("MarkCat"), S("FaceGrandma"), S("FaceXiaoman"), S("FaceZhou"), S("FaceTree"), S("FaceAiyan"), S("FaceDot") };
            messenger.photoIds = new[] { "gate_night", "flower", "mirror", "mirrors", "cups", "classroom", "swing", "window" };
            messenger.photoSprites = new[] { TideSprite("Causeway"), S("Pot5"), S("Flash"), S("Glyph_mirror"), S("Cup"), TideSprite("School"), S("Swing"), S("Glyph_window") };

            // 2. Seeing (Video Call POV Window: live world + cat-eye/friend POV framing + call dialing overlay + hangup).
            var see = Window(shell, windows, "seeing", 720, 460, new Vector2(260, 145), S("MarkSeeing"), out var sBody);
            see.bigSize = new Vector2(1540, 880);
            var max = Block(see.transform.Find("Title"), "Maximize", 0, 0, 38, 30, "D8DDC2");
            max.rectTransform.anchorMin = max.rectTransform.anchorMax = new Vector2(1, 1);
            max.rectTransform.pivot = new Vector2(1, 1);
            max.rectTransform.anchoredPosition = new Vector2(-52, -5);
            Sprite(max.transform, "Glyph", 7, 3, 24, 24, S("Glyph_maximize"));
            UnityEventTools.AddPersistentListener(Button(max).onClick, see.ToggleMaximize);
            var screenBg = Block(sBody, "Glass", 0, 0, 10, 10, "162220"); Stretch(screenBg.rectTransform);
            var raw = new GameObject("World", typeof(RectTransform), typeof(RawImage)).GetComponent<RawImage>();
            raw.transform.SetParent(sBody, false); Stretch(raw.rectTransform); raw.raycastTarget = true;
            var host = sBody.gameObject.AddComponent<WorldHost>();
            host.screen = raw; host.sound = audio;
            host.noise = Sprite(sBody, "No signal", 0, 0, 10, 10, S("Fog"), false); Stretch(host.noise.rectTransform, -20, -20, -20, -20); host.noise.color = new Color(.6f, .66f, .64f, .35f);
            host.catPovMask = Sprite(sBody, "Cat POV Mask", 0, 0, 10, 10, S("CatPovMask"), false); Stretch(host.catPovMask.rectTransform);
            host.povFrame = Sprite(sBody, "POV Frame", 0, 0, 10, 10, S("PovFrame"), false); Stretch(host.povFrame.rectTransform);
            host.pulse = Image("Pulse", sBody, Vector2.zero, Vector2.zero, new Color(1, .95f, .8f, 0)); Stretch(host.pulse.rectTransform);
            // Eye-blink shutters on connect.
            var lidT = Block(sBody, "Blink Top", 0, 0, 10, 10, "0A0F0E"); Stretch(lidT.rectTransform); lidT.gameObject.SetActive(false);
            var lidB = Block(sBody, "Blink Bottom", 0, 0, 10, 10, "0A0F0E"); Stretch(lidB.rectTransform); lidB.gameObject.SetActive(false);
            host.blinkTop = lidT.rectTransform; host.blinkBottom = lidB.rectTransform;
            // Wordless LIVE video-call badge (top-left of Seeing feed).
            var hud = Block(sBody, "Live HUD", 12, 12, 108, 38, "1A2825");
            hud.color = new Color(.10f, .16f, .15f, .78f);
            host.liveHud = hud.gameObject;
            host.liveDot = Sprite(hud.transform, "Live Dot", 10, 13, 12, 12, S("Dot"));
            host.liveFace = Sprite(hud.transform, "Caller Face", 30, 5, 28, 28, null);
            host.signalBars = new Image[3];
            for (int i = 0; i < 3; i++) host.signalBars[i] = Block(hud.transform, "Bar " + i, 68 + i * 10, 24 - i * 5, 6, 8 + i * 5, "9EDCCB");
            // Wordless Hang Up button (bottom-center of Seeing feed).
            var hangup = Block(sBody, "HangUp", 0, 0, 54, 34, "C95B49");
            hangup.rectTransform.anchorMin = hangup.rectTransform.anchorMax = new Vector2(.5f, 0);
            hangup.rectTransform.pivot = new Vector2(.5f, 0);
            hangup.rectTransform.anchoredPosition = new Vector2(0, 10);
            hangup.color = new Color(.80f, .36f, .29f, .88f);
            Sprite(hangup.transform, "Glyph", 13, 5, 28, 24, S("Glyph_hangup"));
            host.hangupButton = Button(hangup);
            // Calling / Dialing overlay (centered friend avatar + expanding rings).
            var dial = Block(sBody, "Calling", 0, 0, 10, 10, "162220"); Stretch(dial.rectTransform);
            host.callOverlay = dial.gameObject;
            Image RingImg(string name)
            {
                var r = Sprite(dial.transform, name, 0, 0, 96, 96, S("Ring"), true);
                r.rectTransform.anchorMin = r.rectTransform.anchorMax = new Vector2(.5f, .5f);
                r.rectTransform.pivot = new Vector2(.5f, .5f); r.rectTransform.anchoredPosition = Vector2.zero;
                return r;
            }
            host.callRingA = RingImg("Ring A");
            host.callRingB = RingImg("Ring B");
            var callBadge = Block(dial.transform, "Avatar Frame", 0, 0, 84, 84, "E3DDC3");
            callBadge.rectTransform.anchorMin = callBadge.rectTransform.anchorMax = new Vector2(.5f, .5f);
            callBadge.rectTransform.pivot = new Vector2(.5f, .5f); callBadge.rectTransform.anchoredPosition = Vector2.zero;
            host.callFace = Sprite(callBadge.transform, "Face", 12, 12, 60, 60, null);

            // 3. Harness (World rules, 4 wordless lanes).
            var har = Window(shell, windows, "harness", 560, 330, new Vector2(330, -270), S("MarkHarness"), out var hBody);
            var harness = canvas.gameObject.AddComponent<HarnessApp>(); harness.sound = audio;
            string[] laneMarks = { "MarkPrism", "MarkSun", "MarkAir", "MarkTime" };
            Cartridge[][] lanes = { new[] { Cartridge.Prism }, new[] { Cartridge.Sun, Cartridge.Rain }, new[] { Cartridge.Cold, Cartridge.WindEast, Cartridge.WindWest }, new[] { Cartridge.Time, Cartridge.Moon } };
            var chips = new System.Collections.Generic.List<HarnessApp.Chip>();
            harness.laneLights = new Image[4];
            for (int l = 0; l < 4; l++) {
                var lane = Block(hBody, "Lane " + l, 0, 4 + l * 68, 544, 62, "D5D5BB");
                Block(lane.transform, "Rule", 6, 6, 52, 52, "496C60");
                Sprite(lane.transform, "Mark", 12, 12, 40, 40, l == 2 ? Plate("MarkAir") : Plate(laneMarks[l]));
                harness.laneLights[l] = Block(lane.transform, "Light", 66, 58, 470, 4, "F2CA8E");
                for (int k = 0; k < lanes[l].Length; k++) {
                    var kind = lanes[l][k];
                    var chip = Block(lane.transform, kind.ToString(), 70 + k * 92, 2, 84, 60, "00000000");
                    chip.color = new Color(0, 0, 0, 0); Button(chip);
                    var art = Sprite(chip.transform, "Art", 4, 2, 76, 56, Plate("Chip" + kind));
                    var shade = Sprite(chip.transform, "Locked", 4, 2, 76, 56, Plate("Chip" + kind)); shade.color = new Color(.12f, .18f, .16f, .7f);
                    var lamp = Block(chip.transform, "Lamp", 78, 8, 5, 14, "738D7B");
                    chip.gameObject.AddComponent<UIPop>().fade = false;
                    chips.Add(new HarnessApp.Chip { kind = kind, root = chip.rectTransform, art = art, lamp = lamp, shade = shade });
                }
            }
            harness.chips = chips.ToArray();
            var time = hBody.Find("Lane 3");
            var leftArrow = Block(time, "Earlier", 272, 16, 32, 32, "C7CEB4"); Sprite(leftArrow.transform, "Glyph", 4, 4, 24, 24, S("Glyph_left"));
            harness.timeTrack = Block(time, "Track", 312, 31, 170, 3, "93A594").rectTransform;
            harness.needle = Block(time, "Needle", 312, 24, 4, 16, "F2CA8E").rectTransform;
            var rightArrow = Block(time, "Later", 490, 16, 32, 32, "C7CEB4"); Sprite(rightArrow.transform, "Glyph", 4, 4, 24, 24, S("Glyph_right"));
            harness.earlier = Button(leftArrow); harness.later = Button(rightArrow);

            // 4. Wishes board.
            var wishes = Window(shell, windows, "wishes", 620, 360, new Vector2(-60, 20), S("MarkBoard"), out var wBody);
            var cork = Block(wBody, "Cork", 0, 0, 10, 10, "B99467"); Stretch(cork.rectTransform);
            shell.cards = new GameObject[5]; shell.cardGlyphs = new Image[15]; shell.cardStamps = new Image[5];
            for (int n = 0; n < 5; n++) {
                float x = n < 3 ? 14 + n * 196 : 112 + (n - 3) * 196, y = n < 3 ? 16 : 164;
                var card = Block(wBody, "Wish " + (n + 1), x, y, 178, 128, "F3EBD3");
                Block(card.transform, "Pin", 83, 6, 12, 12, "E07B65");
                for (int k = 0; k < 3; k++) shell.cardGlyphs[n * 3 + k] = Sprite(card.transform, "Glyph " + k, 14 + k * 52, 38, 46, 46, null);
                shell.cardStamps[n] = Sprite(card.transform, "Stamp", 132, 88, 34, 34, null);
                shell.cards[n] = card.gameObject;
            }
            shell.stampCheck = S("StampCheck"); shell.stampHeart = S("StampHeart");

            // 5. Okb's Drawer folder window (wordless shelf of .drawer treasures + collected wish keepsakes).
            var drawer = Window(shell, windows, "drawer", 500, 320, new Vector2(-80, -40), S("MarkDrawer"), out var dBody);
            var shelfBg = Block(dBody, "Shelf", 0, 0, 10, 10, "E7E0C9"); Stretch(shelfBg.rectTransform);
            var cab = drawer.gameObject.AddComponent<DrawerCabinet>();
            cab.shell = shell; cab.sound = audio; cab.notePreview = S("Glyph_drawing");
            Button DrawerSlot(string name, int col, int rowIdx, Sprite icon, out GameObject go)
            {
                var slot = Block(dBody, name, 18 + col * 92, 18 + rowIdx * 114, 82, 92, "F6F1DF");
                Block(slot.transform, "Lip", 0, 86, 82, 6, "D5CEB4");
                Sprite(slot.transform, "Art", 13, 14, 56, 56, icon);
                go = slot.gameObject;
                return Button(slot);
            }
            cab.keycapButton = DrawerSlot("Keycap", 0, 0, S("Glyph_keycap"), out _);
            cab.shellButton = DrawerSlot("Seashell", 1, 0, S("Glyph_shell"), out _);
            cab.card42Button = DrawerSlot("0x2A", 2, 0, S("Glyph_card42"), out _);
            cab.noteButton = DrawerSlot("Note", 3, 0, S("FileNote"), out _);
            Sprite[] keepArt = { S("Pot5"), S("Glyph_mirror"), S("Keys"), S("Swing"), S("PotBlue") };
            cab.keepsakeSlots = new GameObject[5]; cab.keepsakeButtons = new Button[5]; cab.keepsakePreviews = keepArt;
            for (int i = 0; i < 5; i++)
                cab.keepsakeButtons[i] = DrawerSlot("Keepsake " + (i + 1), i, 1, keepArt[i], out cab.keepsakeSlots[i]);

            // 6. Wordless Picture Preview window (for clicking notes / keepsakes).
            var prev = Window(shell, windows, "preview", 320, 320, new Vector2(0, 10), S("FileNote"), out var pBody);
            var pBg = Block(pBody, "Matte", 0, 0, 10, 10, "2B423D"); Stretch(pBg.rectTransform);
            var pArt = Sprite(pBody, "Artwork", 0, 0, 10, 10, S("Glyph_drawing"), true); Stretch(pArt.rectTransform, 28, 28, 28, 28);
            shell.previewWindow = prev; shell.previewArt = pArt;

            shell.windows = new[] { null, net, see, har, wishes, drawer };

            // Notifications from Okb & friends (top-right, beside Okb).
            var toast = Block(canvas, "Toast", 0, 0, 380, 66, "F3EFE2");
            toast.rectTransform.anchorMin = toast.rectTransform.anchorMax = new Vector2(1, 1);
            toast.rectTransform.pivot = new Vector2(1, 1);
            toast.rectTransform.anchoredPosition = new Vector2(-124, -22);
            shell.toastFace = Sprite(toast.transform, "Face", 12, 11, 44, 44, null);
            shell.toastText = Label(toast.transform, "Text", 68, 12, 300, 44, 20, "2F4A45");
            UnityEventTools.AddPersistentListener(Button(toast).onClick, shell.OpenChat);
            shell.toast = toast.rectTransform;

            // Full-screen pure-black Terminal screen (exact Wish_Terminal look when returning from desktop!).
            var termOverlay = Block(canvas, "TerminalScreen", 0, 0, 10, 10, "000000");
            Stretch(termOverlay.rectTransform);
            termOverlay.raycastTarget = true;
            shell.terminalScreen = termOverlay.gameObject.AddComponent<CanvasGroup>();
            var area = Rect("Console", termOverlay.transform, Vector2.zero, Vector2.zero); Stretch(area, 24, 24, 24, 24);
            var output = Text("Output", area, Vector2.zero, new Vector2(10, 80), "", 26, Hex("E8E5D9"));
            output.verticalOverflow = VerticalWrapMode.Overflow; output.supportRichText = true;
            output.rectTransform.anchorMax = new Vector2(1, 1); output.rectTransform.sizeDelta = new Vector2(0, 80);
            var row = Rect("CommandLine", area, new Vector2(0, 96), new Vector2(0, 40)); row.anchorMax = new Vector2(1, 1);
            var prefix = Text("Prompt", row, Vector2.zero, new Vector2(278, 40), "okb@terminal-ok:~$", 26, Color.green);
            var inputBg = Image("CommandInput", row, new Vector2(276, 0), new Vector2(0, 40), Color.black);
            inputBg.rectTransform.anchorMax = new Vector2(1, 1); inputBg.rectTransform.sizeDelta = new Vector2(-276, 40); inputBg.raycastTarget = true;
            var inputText = Text("Text", inputBg.transform, Vector2.zero, Vector2.zero, "", 26, Hex("E8E5D9")); Stretch(inputText.rectTransform, 2, 0, 2, 0);
            var input = inputBg.gameObject.AddComponent<InputField>();
            input.textComponent = inputText; input.targetGraphic = inputBg; input.lineType = InputField.LineType.SingleLine;
            input.customCaretColor = true; input.caretColor = Color.green; input.caretWidth = 13; input.caretBlinkRate = 1.8f;
            input.selectionColor = new Color(0, .5f, 0, .6f);
            var it = termOverlay.gameObject.AddComponent<IslandTerminal>();
            it.output = output; it.prompt = prefix; it.input = input; it.row = row; it.area = area; it.voice = audio;
        }

        static DesktopWindow Window(DesktopShell shell, Transform parent, string id, float w, float h, Vector2 at, Sprite mark, out RectTransform body)
        {
            var root = Center(parent, id + " window", w, h, 0);
            root.anchoredPosition = at;
            var frame = root.gameObject.AddComponent<Image>(); frame.color = Hex("EEE7CE"); frame.raycastTarget = true;
            var shadow = root.gameObject.AddComponent<Shadow>(); shadow.effectColor = new Color(.12f, .2f, .18f, .35f); shadow.effectDistance = new Vector2(7, -7);
            var title = Block(root, "Title", 0, 0, w, 40, "C7D1B7");
            title.rectTransform.anchorMin = new Vector2(0, 1); title.rectTransform.anchorMax = new Vector2(1, 1);
            title.rectTransform.sizeDelta = new Vector2(0, 40);
            Sprite(title.transform, "Mark", 12, 5, 36, 30, mark);
            for (int i = 0; i < 11; i++) Block(title.transform, "Grip", 62 + i * 7, 16, 3, 9, "A3B29A");
            var close = Block(title.transform, "Close", 0, 0, 38, 30, "D8DDC2");
            close.rectTransform.anchorMin = close.rectTransform.anchorMax = new Vector2(1, 1);
            close.rectTransform.pivot = new Vector2(1, 1);
            close.rectTransform.anchoredPosition = new Vector2(-8, -5);
            for (int i = 0; i < 2; i++) { var slash = Middle(Block(close.transform, "Cut", 11, 14, 16, 3, "516F62").rectTransform); slash.localRotation = Quaternion.Euler(0, 0, i == 0 ? 45 : -45); }
            UnityEventTools.AddStringPersistentListener(Button(close).onClick, shell.Close, id);
            body = Rect("Body", root, Vector2.zero, Vector2.zero);
            Stretch(body, 8, 46, 8, 8);
            var win = root.gameObject.AddComponent<DesktopWindow>();
            win.id = id; win.group = root.gameObject.AddComponent<CanvasGroup>(); win.body = body;
            title.gameObject.AddComponent<WindowTitle>().window = win;
            title.raycastTarget = true;
            return win;
        }
    }
}
