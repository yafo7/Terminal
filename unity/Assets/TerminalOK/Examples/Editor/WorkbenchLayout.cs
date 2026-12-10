using System.IO;
using UnityEditor;
using UnityEditor.Events;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    public static partial class ExampleSceneBuilder
    {
        const string BenchArt = Root + "/Art/Workbench/";
        static Sprite Plate(string id) => AssetDatabase.LoadAssetAtPath<Sprite>(BenchArt+id+".png");
        static Material CoastMaterial => AssetDatabase.LoadAssetAtPath<Material>(BenchArt+"CoastalLight.mat");

        internal static void ImportBench()
        {
            foreach (var path in Directory.GetFiles(BenchArt,"*.png"))
            {
                string asset=path.Replace('\\','/');
                var imp=(TextureImporter)AssetImporter.GetAtPath(asset);
                var settings=new TextureImporterSettings();
                imp.ReadTextureSettings(settings);
                if (imp.textureType==TextureImporterType.Sprite && imp.filterMode==FilterMode.Point &&
                    settings.spriteMeshType==SpriteMeshType.FullRect && imp.textureCompression==TextureImporterCompression.Uncompressed) continue;
                settings.textureType=TextureImporterType.Sprite;
                settings.spriteMeshType=SpriteMeshType.FullRect;
                imp.SetTextureSettings(settings);
                imp.spriteImportMode=SpriteImportMode.Single;
                imp.spritePixelsPerUnit=72;
                imp.mipmapEnabled=false; imp.filterMode=FilterMode.Point; imp.textureCompression=TextureImporterCompression.Uncompressed;
                imp.SaveAndReimport();
            }
            if (!CoastMaterial)
                AssetDatabase.CreateAsset(new Material(Shader.Find("TerminalOK/Coastal Light")),BenchArt+"CoastalLight.mat");
        }

        static Image Block(Transform parent,string name,float x,float y,float w,float h,string color)
            => Image(name,parent,new Vector2(x,y),new Vector2(w,h),Hex(color));
        static Image Stamp(Transform parent,string name,float x,float y,float w,float h,string sprite)
        {
            var image=Block(parent,name,x,y,w,h,"FFFFFF"); image.sprite=Plate(sprite);
            image.preserveAspect=true; return image;
        }
        static RectTransform Center(Transform parent,string name,float w,float h,float y)
        {
            var rect=Rect(name,parent,Vector2.zero,new Vector2(w,h));
            rect.anchorMin=rect.anchorMax=rect.pivot=Vector2.one*.5f;
            rect.anchoredPosition=Vector2.up*y; return rect;
        }
        static RectTransform Middle(RectTransform r)
        {
            r.pivot=new Vector2(.5f,.5f);
            r.anchoredPosition+=new Vector2(r.sizeDelta.x,-r.sizeDelta.y)*.5f;
            return r;
        }

        internal static void InstallDesktop(RectTransform canvas)
        {
            var scaler=canvas.GetComponent<CanvasScaler>();
            scaler.referenceResolution=new Vector2(1120,630); scaler.screenMatchMode=CanvasScaler.ScreenMatchMode.Expand;
            var paper=Stamp(canvas,"Estuary",0,0,640,360,"Estuary");
            paper.preserveAspect=false; Stretch(paper.rectTransform);
            var station=Center(canvas,"Workbench",1120,630,0);
            var board=station.gameObject.AddComponent<WorkbenchDesktop>();
            // Floating reflected light at the horizon; the dock echoes the three application silhouettes.
            var wake=Rect("Sun flecks",station,new Vector2(755,390),new Vector2(100,16));
            Block(wake,"Light",0,4,29,2,"DEE0B3"); Block(wake,"Reflection",36,0,13,2,"E9DEAC"); board.wake=wake;
            var dock=Block(station,"Dock shadow",418,535,284,81,"5D8073").transform;
            Block(dock,"Enamel",0,-4,284,80,"E3DDC3");
            Block(dock,"Lip",0,72,284,4,"B5BCA3");
            for (int i=0;i<3;i++) {
                string name=new[]{"Terminal","Modules","World"}[i], mark=new[]{"Console","Rack","Cat"}[i];
                var launch=Block(dock,name,8+i*91,1,85,66,i==1?"B8C3A6":"DAD9BD");
                var face=Block(launch.transform,"Inset",17,7,52,49,"496C60");
                Stamp(face.transform,"Mark",7,8,39,32,"Mark"+mark);
                var btn=Button(launch);
                if (i==1) UnityEventTools.AddPersistentListener(btn.onClick,board.Open);
                else Link(btn,i==0?"Example_Terminal":"Example_World2D");
            }

            var shell=Center(station,"Modules",896,444,35);
            board.window=shell; board.glass=shell.gameObject.AddComponent<CanvasGroup>();
            Block(shell,"Cast shadow",7,9,896,442,"678C7B");
            var faceplate=Block(shell,"Enamel",0,0,896,444,"EEE7CE");
            faceplate.raycastTarget=true;
            Block(shell,"Side light",0,0,5,444,"FBF0D3");
            Block(shell,"Chrome",5,0,891,45,"C7D1B7");
            Block(shell,"Rail",0,44,896,3,"A7B69D");
            Stamp(shell,"App mark",17,6,36,32,"MarkRack").color=Hex("546A60");
            for (int i=0;i<13;i++) Block(shell,"Speaker",75+i*7,19,3,9,"A3B29A");
            var close=Block(shell,"Close",839,4,48,35,"D8DDC2");
            for (int i=0;i<2;i++) {var slash=Middle(Block(close.transform,"Cut",15,16,18,3,"516F62").rectTransform);slash.localRotation=Quaternion.Euler(0,0,i==0?45:-45);}
            UnityEventTools.AddPersistentListener(Button(close).onClick,board.Close);

            Block(shell,"Viewfinder lip",22,62,472,229,"AAB9A4");
            Block(shell,"Viewfinder",22,60,472,228,"3C5A53");
            var screen=Block(shell,"Live coast",31,69,454,190,"FFFFFF");
            screen.sprite=AssetDatabase.LoadAssetAtPath<Sprite>(Root+"/Art/Coast/coast-approved-v03.png");
            screen.material=CoastMaterial;
            var display=screen.gameObject.AddComponent<CoastDisplay>(); display.screen=screen;
            AddPreviewCat(board,screen);
            var ruler=Block(shell,"Time rail",100,273,288,2,"93A594"); board.timeTrack=ruler;
            for (int i=0;i<=24;i++) Block(shell,"Index",100+i*12,270,1,i%4==0?7:4,"91A393");
            board.needle=Block(shell,"Read head",98,267,4,12,"F2CA8E").rectTransform;
            for (int i=0;i<2;i++) {
                var step=Block(shell,i==0?"Past":"Future",i==0?34:432,260,48,25,"648478");
                for (int j=0;j<5;j++) Block(step.transform,"Arrow",i==0?19+j:25-j,11-j,2,2+j*2,"EEE5C7");
                var btn=Button(step);var cols=btn.colors;cols.disabledColor=new Color(.65f,.65f,.65f,.50f);btn.colors=cols;
                if(i==0){board.past=btn;UnityEventTools.AddPersistentListener(btn.onClick,board.Earlier);}
                else {board.future=btn;UnityEventTools.AddPersistentListener(btn.onClick,board.Later);}
            }
            var bank=Block(shell,"Patch field",508,60,365,228,"CCD0B7").transform;
            board.bays=new RectTransform[4];board.lamps=new Image[4];
            string[] symbols={"Prism","Rain","Cold","Time"};
            string[] keys={"DBAA86","86B6B6","9FC6B8","BFAAC5"};
            for (int i=0;i<4;i++) {
                int x=17+(i%2)*174,y=10+(i/2)*108;
                var slot=Block(bank,symbols[i]+" socket",x,y,155,101,"B9C4AB");
                Block(slot.transform,"Well",19,7,117,87,"678575");
                Block(slot.transform,"Contact",24,11,107,76,"789481");
                Stamp(slot.transform,"Engraving",54,27,47,39,"Mark"+symbols[i]).color=new Color(.95f,1f,.91f,.66f);
                for(int k=0;k<4;k++)Block(slot.transform,"Pin",48+k*15,86,7,5,"DCCCA5");
                board.lamps[i]=Block(slot.transform,"Lamp",145,13,4,13,"738D7B");
                Block(slot.transform,"Key",5,13,4,37,keys[i]);
                board.bays[i]=Middle(Rect("Seat",slot.transform,new Vector2(10,0),new Vector2(136,100)));
            }

            var tray=Block(shell,"Parts tray",22,305,851,119,"D5D5BB");
            board.tray=tray.rectTransform;
            Block(tray.transform,"Tray edge",0,0,851,4,"B6C2A8");
            var layer=Rect("Cartridges",shell,Vector2.zero,new Vector2(896,444));
            board.parts=new BenchCartridge[5];
            foreach(Cartridge id in System.Enum.GetValues(typeof(Cartridge))) {
                int i=(int)id;
                var nest=Block(tray.transform,id+" nest",13+i*168,12,154,96,"C7CEB4");
                var rest=Middle(Rect("Rest",nest.transform,new Vector2(12,0),new Vector2(130,96)));
                var image=Stamp(layer,id.ToString(),0,0,121,99,"Chip"+id);
                Middle(image.rectTransform);
                Vector3 origin = (id==Cartridge.Prism ? board.bays[0] : rest).position;
                image.rectTransform.position=origin;
                image.raycastTarget=true;
                var piece=image.gameObject.AddComponent<BenchCartridge>();piece.board=board;piece.kind=id;piece.home=rest;
                board.parts[i]=piece;
            }
        }

        internal static void AddPreviewCat(WorkbenchDesktop board,Image screen)
        {
            var cat=Stamp(screen.transform,"Time echo",0,0,21,15,"Kitten0");
            cat.material=CoastMaterial;
            var light=cat.gameObject.AddComponent<CoastDisplay>();light.screen=cat;light.landscape=false;
            var rect=cat.rectTransform;
            rect.anchorMin=rect.anchorMax=new Vector2(.397f,.146f);rect.pivot=new Vector2(.5f,.08f);
            rect.anchoredPosition=Vector2.zero;
            board.previewCat=rect;
            board.coastLimits=new Vector2(screen.sprite.bounds.min.x,screen.sprite.bounds.max.x);
            cat.gameObject.SetActive(false);
        }
        internal static void InstallWorld(Camera camera,SpriteRenderer coast,Transform actors)
        {
            var fit=camera.GetComponent<ExampleAspectCamera>(); if (fit) fit.enabled=false;
            coast.sharedMaterial=CoastMaterial;
            var view=coast.gameObject.AddComponent<CoastDisplay>();view.scenery=coast;
            var cat=new GameObject("Coast cat",typeof(SpriteRenderer));
            cat.transform.SetParent(actors,false);
            Bounds box=coast.bounds;
            cat.transform.position=new Vector3(Mathf.Lerp(box.min.x,box.max.x,.397f),
                Mathf.Lerp(box.min.y,box.max.y,.193f)+.19f,0);
            cat.transform.localScale=new Vector3(1.16f,1.16f,1);
            var motor=cat.AddComponent<CoastCat>();motor.body=cat.GetComponent<SpriteRenderer>();
            motor.frames=new Sprite[7];for(int i=0;i<7;i++)motor.frames[i]=Plate("Kitten"+i);
            motor.body.sprite=motor.frames[0];motor.body.sortingOrder=20;motor.body.sharedMaterial=CoastMaterial;
            motor.view=camera;motor.panorama=coast;
            motor.desktop=cat.AddComponent<ExampleSceneLink>();motor.desktop.sceneName="Example_Desktop";
            var lighting=cat.AddComponent<CoastDisplay>();lighting.scenery=motor.body;lighting.landscape=false;
            camera.orthographicSize=box.extents.y*.73f;
            camera.transform.position=new Vector3(cat.transform.position.x,cat.transform.position.y+camera.orthographicSize*.53f,-10);
        }
    }
}
