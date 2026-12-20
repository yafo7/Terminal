using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Batched UI graphic drawing dashed auto-links and solid player-drawn links on the NotE corkboard.
    public sealed class NoteLinkCanvas : MaskableGraphic
    {
        public struct LineSpec
        {
            public Vector2 A;
            public Vector2 B;
            public bool Dashed;
            public Color Color;
        }

        readonly List<LineSpec> lines = new List<LineSpec>();

        public void SetLines(List<LineSpec> newLines)
        {
            lines.Clear();
            if (newLines != null) lines.AddRange(newLines);
            SetVerticesDirty();
        }

        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            for (int i = 0; i < lines.Count; i++)
            {
                var l = lines[i];
                if (!l.Dashed)
                {
                    AddSegment(vh, l.A, l.B, 2.5f, l.Color);
                }
                else
                {
                    float dist = Vector2.Distance(l.A, l.B);
                    if (dist < 4f) continue;
                    Vector2 dir = (l.B - l.A) / dist;
                    float pos = 0f;
                    const float dash = 10f, gap = 7f;
                    while (pos < dist)
                    {
                        float end = Mathf.Min(dist, pos + dash);
                        AddSegment(vh, l.A + dir * pos, l.A + dir * end, 2f, l.Color);
                        pos += dash + gap;
                    }
                }
            }
        }

        static void AddSegment(VertexHelper vh, Vector2 a, Vector2 b, float width, Color col)
        {
            Vector2 d = b - a;
            float len = d.magnitude;
            if (len < 0.01f) return;
            Vector2 perp = new Vector2(-d.y, d.x) / len * (width * 0.5f);

            int idx = vh.currentVertCount;
            vh.AddVert(a - perp, col, Vector2.zero);
            vh.AddVert(a + perp, col, Vector2.zero);
            vh.AddVert(b + perp, col, Vector2.zero);
            vh.AddVert(b - perp, col, Vector2.zero);
            vh.AddTriangle(idx, idx + 1, idx + 2);
            vh.AddTriangle(idx, idx + 2, idx + 3);
        }
    }
}
