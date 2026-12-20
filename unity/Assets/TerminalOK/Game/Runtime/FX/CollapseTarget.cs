using System.Collections;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Drives freeze -> glitch tear -> pixel dissolve + rising cool-white pixel particles.
    // Works on both SpriteRenderer (View objects) and Graphic (UI icons/windows).
    public sealed class CollapseTarget : MonoBehaviour
    {
        public string targetId;
        public Texture2D maskTexture;
        public Shader spriteCollapseShader;
        public Shader uiCollapseShader;
        public Color edgeColor = new Color(0.86f, 0.96f, 1f, 1f);
        public float glitchBlockPx = 6f;

        SpriteRenderer spriteRenderer;
        Graphic uiGraphic;
        Material runtimeMat;
        ParticleSystem dissolveParticles;
        Coroutine activeRoutine;

        static Texture2D cachedNoise;
        static readonly int PropCollapse = Shader.PropertyToID("_Collapse");
        static readonly int PropFreeze = Shader.PropertyToID("_Freeze");
        static readonly int PropGlitchBlock = Shader.PropertyToID("_GlitchBlock");
        static readonly int PropMaskTex = Shader.PropertyToID("_MaskTex");
        static readonly int PropNoiseTex = Shader.PropertyToID("_NoiseTex");
        static readonly int PropEdgeColor = Shader.PropertyToID("_EdgeColor");

        public float CurrentProgress { get; private set; }

        void Awake()
        {
            spriteRenderer = GetComponent<SpriteRenderer>();
            uiGraphic = GetComponent<Graphic>();
        }

        void OnDestroy()
        {
            if (runtimeMat != null) Destroy(runtimeMat);
        }

        static Texture2D GetNoiseTexture()
        {
            if (cachedNoise != null) return cachedNoise;
            const int size = 64;
            cachedNoise = new Texture2D(size, size, TextureFormat.R8, false)
            {
                filterMode = FilterMode.Point,
                wrapMode = TextureWrapMode.Repeat,
                name = "CollapseNoise64"
            };
            var px = new Color32[size * size];
            uint seed = 0x7A91E3u;
            for (int i = 0; i < px.Length; i++)
            {
                seed = seed * 1664525u + 1013904223u;
                byte v = (byte)((seed >> 24) & 0xFF);
                px[i] = new Color32(v, v, v, 255);
            }
            cachedNoise.SetPixels32(px);
            cachedNoise.Apply(false, true);
            return cachedNoise;
        }

        void EnsureMaterial()
        {
            if (runtimeMat != null) return;
            Shader shader = spriteRenderer != null
                ? (spriteCollapseShader != null ? spriteCollapseShader : Shader.Find("TerminalOK/CollapseSprite"))
                : (uiCollapseShader != null ? uiCollapseShader : Shader.Find("TerminalOK/CollapseUI"));
            if (shader == null) return;

            runtimeMat = new Material(shader) { name = name + "_CollapseMat" };
            runtimeMat.SetTexture(PropNoiseTex, GetNoiseTexture());
            runtimeMat.SetTexture(PropMaskTex, maskTexture != null ? maskTexture : Texture2D.whiteTexture);
            runtimeMat.SetFloat(PropGlitchBlock, glitchBlockPx);
            runtimeMat.SetColor(PropEdgeColor, edgeColor);

            if (spriteRenderer != null) spriteRenderer.material = runtimeMat;
            else if (uiGraphic != null) uiGraphic.material = runtimeMat;
        }

        void EnsureParticles()
        {
            if (dissolveParticles != null || spriteRenderer == null) return;
            var go = new GameObject("CollapseParticles");
            go.layer = gameObject.layer;
            go.transform.SetParent(transform, false);
            dissolveParticles = go.AddComponent<ParticleSystem>();
            var main = dissolveParticles.main;
            main.playOnAwake = false;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.45f, 1.1f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.25f, 0.9f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.04f, 0.09f);
            main.startColor = new ParticleSystem.MinMaxGradient(edgeColor, Color.white);
            main.gravityModifier = -0.18f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            var emission = dissolveParticles.emission;
            emission.rateOverTime = 0f;
            var shape = dissolveParticles.shape;
            shape.shapeType = ParticleSystemShapeType.Rectangle;
            var bounds = spriteRenderer.bounds;
            shape.scale = new Vector3(Mathf.Max(0.2f, bounds.size.x), Mathf.Max(0.2f, bounds.size.y), 0.1f);
            var renderer = dissolveParticles.GetComponent<ParticleSystemRenderer>();
            var pMat = new Material(Shader.Find("Sprites/Default"));
            renderer.sharedMaterial = pMat;
            renderer.sortingOrder = spriteRenderer.sortingOrder + 5;
        }

        public void SetCollapse(float progress, bool freeze)
        {
            CurrentProgress = Mathf.Clamp01(progress);
            EnsureMaterial();
            if (runtimeMat != null)
            {
                runtimeMat.SetFloat(PropFreeze, freeze ? 1f : 0f);
                runtimeMat.SetFloat(PropCollapse, CurrentProgress);
            }
            else if (uiGraphic != null)
            {
                var c = uiGraphic.color;
                c.a = 1f - CurrentProgress;
                uiGraphic.color = c;
            }
            else if (spriteRenderer != null)
            {
                var c = spriteRenderer.color;
                c.a = 1f - CurrentProgress;
                spriteRenderer.color = c;
            }
        }

        public void ResetVisual()
        {
            if (activeRoutine != null) { StopCoroutine(activeRoutine); activeRoutine = null; }
            SetCollapse(0f, false);
        }

        public Coroutine PlayCollapse(float duration)
        {
            if (activeRoutine != null) StopCoroutine(activeRoutine);
            activeRoutine = StartCoroutine(CollapseRoutine(Mathf.Max(0.1f, duration)));
            return activeRoutine;
        }

        IEnumerator CollapseRoutine(float duration)
        {
            EnsureMaterial();
            EnsureParticles();

            // Phase 1: Freeze & mild desaturation (25%)
            float freezeTime = duration * 0.25f;
            SetCollapse(0.02f, true);
            float t = 0f;
            while (t < freezeTime)
            {
                t += Time.unscaledDeltaTime;
                yield return null;
            }

            // Phase 2 & 3: Glitch block tear + pixel dissolve + rising cool-white particles (75%)
            float dissolveTime = duration * 0.75f;
            if (dissolveParticles != null)
            {
                var em = dissolveParticles.emission;
                em.rateOverTime = 28f;
                dissolveParticles.Play();
            }

            t = 0f;
            while (t < dissolveTime)
            {
                t += Time.unscaledDeltaTime;
                float k = Mathf.Clamp01(t / dissolveTime);
                SetCollapse(k, true);
                yield return null;
            }
            SetCollapse(1f, true);
            if (dissolveParticles != null)
            {
                var em = dissolveParticles.emission;
                em.rateOverTime = 0f;
            }
            activeRoutine = null;
        }
    }
}
