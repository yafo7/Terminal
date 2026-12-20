using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Bottom dialogue bar inside CallWindow: speaker portrait, name, text, clickable choices.
    public sealed class ViewDialoguePanel : MonoBehaviour
    {
        public GameObject rootObject;
        public Image speakerPortrait;
        public Text speakerNameText;
        public Text bodyText;
        public Button advanceButton;
        public RectTransform choicesRoot;

        DialogueRunner runner;
        readonly List<GameObject> spawnedChoices = new List<GameObject>();

        public bool IsShowing => rootObject != null ? rootObject.activeSelf : gameObject.activeSelf;

        public void Initialize(DialogueRunner dialogueRunner)
        {
            runner = dialogueRunner;
            if (speakerNameText != null) speakerNameText.font = GameFonts.UI;
            if (bodyText != null) bodyText.font = GameFonts.UI;
            if (advanceButton != null)
            {
                advanceButton.onClick.RemoveAllListeners();
                advanceButton.onClick.AddListener(() => runner?.Advance());
            }
            if (runner != null)
            {
                runner.NodePresented += HandleNodePresented;
                runner.DialogueClosed += Hide;
            }
            Hide();
        }

        void HandleNodePresented(DialogueNode node, List<DialogueChoice> choices)
        {
            if (rootObject != null) rootObject.SetActive(true);
            else gameObject.SetActive(true);

            string nameStr = !string.IsNullOrEmpty(node.speakerNameOverride)
                ? node.speakerNameOverride
                : (node.speaker != null ? node.speaker.displayName : "");
            if (speakerNameText != null) speakerNameText.text = nameStr;
            if (speakerPortrait != null)
            {
                speakerPortrait.sprite = node.speaker != null ? node.speaker.portrait : null;
                speakerPortrait.enabled = node.speaker != null && node.speaker.portrait != null;
            }
            if (bodyText != null) bodyText.text = node.text ?? "";

            for (int i = 0; i < spawnedChoices.Count; i++)
                if (spawnedChoices[i] != null) Destroy(spawnedChoices[i]);
            spawnedChoices.Clear();

            bool hasChoices = choices != null && choices.Count > 0;
            if (advanceButton != null) advanceButton.gameObject.SetActive(!hasChoices);
            if (choicesRoot != null) choicesRoot.gameObject.SetActive(hasChoices);

            if (hasChoices && choicesRoot != null)
            {
                for (int i = 0; i < choices.Count; i++)
                {
                    int idx = i;
                    var btnGo = new GameObject("Choice_" + i, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                    btnGo.transform.SetParent(choicesRoot, false);
                    btnGo.GetComponent<Image>().color = new Color(0.86f, 0.92f, 0.87f, 1f);
                    btnGo.GetComponent<LayoutElement>().preferredHeight = 28f;

                    var tGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
                    tGo.transform.SetParent(btnGo.transform, false);
                    var tr = (RectTransform)tGo.transform;
                    tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
                    tr.offsetMin = new Vector2(10f, 2f); tr.offsetMax = new Vector2(-10f, -2f);
                    var txt = tGo.GetComponent<Text>();
                    txt.font = GameFonts.UI;
                    txt.fontSize = 14;
                    txt.alignment = TextAnchor.MiddleLeft;
                    txt.color = new Color(0.12f, 0.16f, 0.14f, 1f);
                    txt.text = "▸ " + choices[i].text;

                    btnGo.GetComponent<Button>().onClick.AddListener(() => runner?.PickChoice(idx));
                    spawnedChoices.Add(btnGo);
                }
            }
        }

        public void Hide()
        {
            if (rootObject != null) rootObject.SetActive(false);
            else gameObject.SetActive(false);
        }
    }
}
