using UnityEngine;

namespace TerminalOK.Examples
{
    [ExecuteAlways, RequireComponent(typeof(Camera))]
    [AddComponentMenu("Terminal OK/Examples/Aspect Camera")]
    public sealed class ExampleAspectCamera : MonoBehaviour
    {
        [Tooltip("参考图对应的世界宽高；适配时完整显示画面。")]
        public Vector2 referenceWorldSize = new Vector2(16, 9);
        private void OnEnable() { Fit(); }
        private void OnValidate() { Fit(); }
        private void Update() { Fit(); }
        public void Fit()
        {
            Camera cameraComponent = GetComponent<Camera>();
            if (cameraComponent == null) return;
            float aspect = Mathf.Max(0.01f, cameraComponent.aspect);
            cameraComponent.orthographicSize = Mathf.Max(referenceWorldSize.y * .5f, referenceWorldSize.x / aspect * .5f);
        }
    }
}
