using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    public static partial class ExampleSceneBuilder
    {
        const string Tide = Root + "/Art/Tide/";
        static Sprite TideSprite(string id) => AssetDatabase.LoadAssetAtPath<Sprite>(Tide + id + ".png");
        static void ImportTide()
        {
            foreach(var path in Directory.GetFiles(Tide,"*.png")) {
                string asset = path.Replace('\\','/');
                if (!TideSprite(Path.GetFileNameWithoutExtension(path))) ImportSprite(asset,100);
            }
        }
        static Image Inlay(Transform parent,string name,float x,float y,float width,float height,string art)
        {
            var image=Block(parent,name,x,y,width,height,"FFFFFF");
            image.sprite=TideSprite(art); image.preserveAspect=true;
            return image;
        }
        static void WishDesktop()
        {
            var desktop=UnityEngine.Object.FindObjectOfType<WorkbenchDesktop>();
            desktop.island=true;
            var dock=desktop.transform.Find("Dock shadow");
            dock.Find("Terminal").GetComponent<ExampleSceneLink>().sceneName="Wish_Terminal";
            dock.Find("World").GetComponent<ExampleSceneLink>().sceneName="Wish_Coast";

            // The original monitor shows the selected hardware while the coast is out of sight.
            Remove(desktop.window,"Live coast");
            desktop.previewCat=null;
            var monitor=Block(desktop.window,"Cartridge monitor",31,69,454,190,"476560");
            var bezel=desktop.window.Find("Viewfinder");
            monitor.transform.SetSiblingIndex(bezel.GetSiblingIndex()+1);
            for(int i=0;i<2;i++) {
                int x=i==0?21:410;
                Block(monitor.transform,"Registration cut",x,22,22,2,"8BA89B");
                Block(monitor.transform,"Registration cut",x,165,22,2,"8BA89B");
            }
            desktop.inspected=Stamp(monitor.transform,"Inspected cartridge",159,39,136,112,"ChipRain");
        }
        static void WishCoast()
        {
            ImportTide();
            var cat=UnityEngine.Object.FindObjectOfType<CoastCat>();
            var props=GameObject.Find("Interactables").transform;
            var w=props.gameObject.AddComponent<IslandWish>(); w.cat=cat; cat.wish=w;
            w.rooms=new SpriteRenderer[3];
            var plane=cat.panorama;
            string[] rooms={"Island","Causeway","Town"};
            for(int i=0;i<rooms.Length;i++) {
                var panel=i==0 ? plane : UnityEngine.Object.Instantiate(plane,plane.transform.parent);
                panel.name=rooms[i]; panel.sprite=TideSprite(rooms[i]);
                var size=panel.sprite.bounds.size;
                panel.transform.localScale=new Vector3(16/size.x,9/size.y,1);
                // Align the three walkable surfaces at the actual painted plank height.
                float deckUV=new[]{.180f,.192f,.170f}[i];
                panel.transform.position=new Vector3((i-1)*16,-2.9f+4.5f-9*deckUV,0);
                panel.GetComponent<CoastDisplay>().cleanPanorama=true;
                w.rooms[i]=panel;
            }
            const float floor=-2.9f;
            cat.hoursPerSecond=0; cat.transform.position=new Vector3(-20,floor+.19f,0);
            var actors=GameObject.Find("Actors").transform;
            w.sister=SetPiece("Sister",actors,TideSprite("Sister"),-17.3f,floor,1.16f,16);
            w.brother=SetPiece("Brother",actors,TideSprite("Brother"),-18.02f,floor,.96f,15);
            w.pillar=SetPiece("Tidal pillar",props,TideSprite("Pillar"),-3.6f,floor,1.47f,12);
            w.gate=SetPiece("Causeway barrier",props,TideSprite("Gate"),5.4f,floor,.76f,14);
            w.town=new GameObject("School entrance").transform; w.town.SetParent(props,false);
            w.town.position=new Vector3(18.9f,floor,0);
            cat.view.transform.position=new Vector3(cat.transform.position.x,-1,-10);
            var canvas=Canvas(cat.view); w.canvas=canvas;
            w.key=Inlay(canvas,"Approach glint",0,0,39,39,"CutGlint");
            w.key.rectTransform.anchorMin=w.key.rectTransform.anchorMax=w.key.rectTransform.pivot=Vector2.one*.5f;
            w.key.gameObject.AddComponent<Shadow>().effectColor=Hex("48878A");
            var bubble=Inlay(canvas,"Thought",0,0,86,86,"CutBubble");
            w.speech=bubble.rectTransform;
            w.speech.anchorMin=w.speech.anchorMax=Vector2.one*.5f;
            w.speech.pivot=new Vector2(.36f,.03f);
            w.picture=Inlay(bubble.transform,"Memory",22,14,46,47,"CutSun");
            w.pictures=new[]{TideSprite("CutSun"),TideSprite("Gate"),TideSprite("CutSun"),TideSprite("School"),Plate("Kitten0"),Plate("Kitten0"),TideSprite("CutMoon")};
            w.voice=props.gameObject.AddComponent<AudioSource>(); w.voice.playOnAwake=false;
            w.lines=new AudioClip[6];
            for(int i=0;i<w.lines.Length;i++) w.lines[i]=AssetDatabase.LoadAssetAtPath<AudioClip>(Root+"/Art/IslandVoices/Line"+i+".wav");
            bubble.gameObject.SetActive(false); w.key.enabled=false;
        }
    }
}
