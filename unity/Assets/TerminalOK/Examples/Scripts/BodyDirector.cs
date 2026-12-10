using UnityEngine;

namespace TerminalOK.Examples
{
    // Wish_Body holds every borrowed body; only the one being seen is awake.
    public sealed class BodyDirector : MonoBehaviour
    {
        public StoryBody[] bodies = new StoryBody[0];
        public string fallback = "tv";

        void Awake()
        {
            string id = IslandSession.Body;
            bool any = false;
            foreach (var b in bodies) if (b && b.id == id) any = true;
            if (!any) id = fallback;
            foreach (var b in bodies) if (b) b.gameObject.SetActive(b.id == id);
        }
        public StoryBody Current
        {
            get { foreach (var b in bodies) if (b && b.gameObject.activeSelf) return b; return null; }
        }
    }
}
