using TerminalOK.Game.Runtime;
using UnityEditor;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    [CustomEditor(typeof(StateLayer))]
    public sealed class StateLayerEditor : UnityEditor.Editor
    {
        public override void OnInspectorGUI()
        {
            DrawDefaultInspector();
            var layer = (StateLayer)target;
            EditorGUILayout.Space(6f);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Preview Active"))
            {
                Undo.RecordObject(layer.targetObject != null ? layer.targetObject : layer.gameObject, "Preview StateLayer Active");
                layer.PreviewInEditor(true);
            }
            if (GUILayout.Button("Preview Inactive"))
            {
                Undo.RecordObject(layer.targetObject != null ? layer.targetObject : layer.gameObject, "Preview StateLayer Inactive");
                layer.PreviewInEditor(false);
            }
            EditorGUILayout.EndHorizontal();
        }
    }
}
