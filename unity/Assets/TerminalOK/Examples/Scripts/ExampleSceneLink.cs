using UnityEngine;
using UnityEngine.SceneManagement;

namespace TerminalOK.Examples
{
    [AddComponentMenu("Terminal OK/Examples/Scene Link")]
    public sealed class ExampleSceneLink : MonoBehaviour
    {
        [Tooltip("Build Settings 中的示例场景名称。仅用于预览跳转。")]
        public string sceneName;

        public void Open()
        {
            if (!string.IsNullOrEmpty(sceneName) && Application.CanStreamedLevelBeLoaded(sceneName))
                SceneManager.LoadScene(sceneName);
        }
    }
}
