using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    public sealed class CoastDisplay : MonoBehaviour
    {
        public SpriteRenderer scenery;
        public Image screen;
        public bool landscape = true;
        public bool cleanPanorama;
        Material instance;

        void OnEnable()
        {
            var source = scenery ? scenery.sharedMaterial : screen.material;
            instance = new Material(source);
            if (scenery) scenery.sharedMaterial = instance; else screen.material = instance;
            Update();
        }
        void Update()
        {
            instance.SetVector("_Controls", new Vector4(WorkbenchSession.ColorOn ? 1 : 0,
                WorkbenchSession.Wet ? 1 : 0, WorkbenchSession.Cold ? 1 : 0, WorkbenchSession.Hour));
            instance.SetFloat("_Terrain", landscape ? 1 : 0);
            instance.SetFloat("_CleanPanorama", cleanPanorama || IslandSession.Seeing ? 1 : 0);
            instance.SetFloat("_PreviewCrop", screen && landscape ? Mathf.Clamp01((16f/9f)*screen.rectTransform.rect.height/screen.rectTransform.rect.width) : 1);
            instance.SetFloat("_Sun", WorkbenchSession.Weather == Cartridge.Sun ? 1 : 0);
        }
        void OnDisable()
        {
            if (scenery) scenery.sharedMaterial = template; else screen.material = template;
            if (instance) Destroy(instance);
        }
        Material template;
        void Awake() { template = scenery ? scenery.sharedMaterial : screen.material; }
    }
}
