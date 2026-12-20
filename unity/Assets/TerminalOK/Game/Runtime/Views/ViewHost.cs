using System.Collections;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Loads View_<TimePoint>_<Character> additively on Layer 8 and renders live into CallWindow's RenderTexture.
    public sealed class ViewHost : MonoBehaviour
    {
        public const int ViewLayer = 8;
        public int renderWidth = 1280;
        public int renderHeight = 720;
        public RawImage screenImage;

        GameContext ctx;
        CallWindow callWindow;
        RenderTexture target;

        public string LoadedSceneName { get; private set; }
        public ViewRoot ActiveViewRoot { get; private set; }
        public bool IsBusy { get; private set; }

        void Awake()
        {
            target = new RenderTexture(renderWidth, renderHeight, 16)
            {
                filterMode = FilterMode.Point,
                name = "CallViewRT"
            };
            if (screenImage != null)
            {
                screenImage.texture = target;
                screenImage.enabled = false;
            }
        }

        void OnDestroy()
        {
            if (target != null)
            {
                target.Release();
                Destroy(target);
            }
        }

        public void Initialize(GameContext context, CallWindow window)
        {
            ctx = context;
            callWindow = window;
        }

        public void OpenView(ViewDef view, bool fast)
        {
            if (view == null || string.IsNullOrEmpty(view.sceneName)) return;
            StopAllCoroutines();
            StartCoroutine(LoadRoutine(view, fast));
        }

        public void CloseView()
        {
            if (string.IsNullOrEmpty(LoadedSceneName) && !IsBusy)
            {
                callWindow?.HideCallWindow();
                return;
            }
            StopAllCoroutines();
            if (isActiveAndEnabled)
                StartCoroutine(UnloadRoutine());
            else
            {
                IsBusy = false;
                LoadedSceneName = null;
                ActiveViewRoot = null;
                callWindow?.HideCallWindow();
            }
        }

        IEnumerator LoadRoutine(ViewDef view, bool fast)
        {
            IsBusy = true;
            if (!string.IsNullOrEmpty(LoadedSceneName))
                yield return UnloadInternal();

            bool showSevenYearsFx = view.timePoint != null && view.timePoint.era == EraKind.SevenYearsAgo &&
                ctx != null && ctx.Database != null && ctx.Database.loopConfig != null &&
                ctx.Database.loopConfig.showSevenYearsAgoTransitionFx;

            callWindow?.BeginDialTransition(view, showSevenYearsFx, fast);

            float dialTime = fast ? 0.03f : 0.72f;
            float elapsed = 0f;
            var op = SceneManager.LoadSceneAsync(view.sceneName, LoadSceneMode.Additive);
            if (op == null)
            {
                Debug.LogError("[ViewHost] Could not load scene: " + view.sceneName);
                IsBusy = false;
                yield break;
            }

            while (!op.isDone || elapsed < dialTime)
            {
                elapsed += Time.unscaledDeltaTime;
                callWindow?.TickDialTransition(elapsed, dialTime);
                yield return null;
            }

            var scene = SceneManager.GetSceneByName(view.sceneName);
            LoadedSceneName = view.sceneName;
            ActiveViewRoot = null;

            foreach (var root in scene.GetRootGameObjects())
            {
                foreach (var tr in root.GetComponentsInChildren<Transform>(true))
                    tr.gameObject.layer = ViewLayer;
                foreach (var al in root.GetComponentsInChildren<AudioListener>(true))
                    al.enabled = false;
                foreach (var es in root.GetComponentsInChildren<EventSystem>(true))
                    es.gameObject.SetActive(false);
                foreach (var cam in root.GetComponentsInChildren<Camera>(true))
                {
                    cam.targetTexture = target;
                    cam.tag = "Untagged";
                    cam.cullingMask = 1 << ViewLayer;
                }
                if (ActiveViewRoot == null)
                    ActiveViewRoot = root.GetComponentInChildren<ViewRoot>(true);
            }

            if (ActiveViewRoot != null)
                ActiveViewRoot.Bind(ctx, callWindow, view);

            if (screenImage != null) screenImage.enabled = true;
            callWindow?.FinishDialTransition(view, showSevenYearsFx);
            IsBusy = false;
        }

        IEnumerator UnloadRoutine()
        {
            IsBusy = true;
            yield return UnloadInternal();
            callWindow?.HideCallWindow();
            IsBusy = false;
        }

        IEnumerator UnloadInternal()
        {
            string toUnload = LoadedSceneName;
            LoadedSceneName = null;
            ActiveViewRoot = null;
            if (screenImage != null) screenImage.enabled = false;
            if (!string.IsNullOrEmpty(toUnload))
            {
                var scene = SceneManager.GetSceneByName(toUnload);
                if (scene.isLoaded)
                {
                    var op = SceneManager.UnloadSceneAsync(scene);
                    while (op != null && !op.isDone) yield return null;
                }
            }
        }
    }
}
