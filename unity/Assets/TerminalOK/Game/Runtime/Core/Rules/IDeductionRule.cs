using System.Collections.Generic;

namespace TerminalOK.Game.Core
{
    public interface IDeductionRule
    {
        List<TagLink> GetAutoLinks(GameContext ctx);
        bool TryEvaluateBoard(GameContext ctx, out string feedback);
    }

    public sealed class OuterWildsLogRule : IDeductionRule
    {
        public List<TagLink> GetAutoLinks(GameContext ctx)
        {
            var links = new List<TagLink>();
            if (ctx == null || ctx.Database == null) return links;
            var seen = new HashSet<TagLink>();
            var owned = ctx.Persistent.Note.Tags;
            for (int i = 0; i < owned.Count; i++)
            {
                var tag = ctx.Database.FindTag(owned[i]);
                if (tag == null || tag.relatedTags == null) continue;
                for (int j = 0; j < tag.relatedTags.Count; j++)
                {
                    var rel = tag.relatedTags[j];
                    if (rel == null || !ctx.Persistent.Note.HasTag(rel.id)) continue;
                    var link = new TagLink(tag.id, rel.id);
                    if (seen.Add(link)) links.Add(link);
                }
            }
            return links;
        }

        public bool TryEvaluateBoard(GameContext ctx, out string feedback)
        {
            feedback = null;
            return false; // Placeholder: Ship Log style — no pass/fail judgment.
        }
    }
}
