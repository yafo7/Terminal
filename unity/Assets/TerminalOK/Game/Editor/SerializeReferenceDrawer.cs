using System;
using System.Collections.Generic;
using System.Linq;
using TerminalOK.Game.Core;
using UnityEditor;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    public abstract class PolymorphicReferenceDrawer<TBase> : PropertyDrawer where TBase : class
    {
        static List<Type> cachedTypes;

        static List<Type> GetDerivedTypes()
        {
            if (cachedTypes != null) return cachedTypes;
            cachedTypes = TypeCache.GetTypesDerivedFrom<TBase>()
                .Where(t => !t.IsAbstract && !t.IsGenericType && t.GetConstructor(Type.EmptyTypes) != null)
                .OrderBy(t => t.Name)
                .ToList();
            return cachedTypes;
        }

        public override float GetPropertyHeight(SerializedProperty property, GUIContent label)
        {
            if (property.managedReferenceValue == null)
                return EditorGUIUtility.singleLineHeight + 4f;
            return EditorGUI.GetPropertyHeight(property, label, true) + EditorGUIUtility.singleLineHeight + 4f;
        }

        public override void OnGUI(Rect position, SerializedProperty property, GUIContent label)
        {
            EditorGUI.BeginProperty(position, label, property);
            var headerRect = new Rect(position.x, position.y, position.width, EditorGUIUtility.singleLineHeight);
            string typeName = property.managedReferenceValue != null ? property.managedReferenceValue.GetType().Name : "(None)";

            var btnRect = new Rect(headerRect.x + EditorGUIUtility.labelWidth, headerRect.y, headerRect.width - EditorGUIUtility.labelWidth, headerRect.height);
            var labelRect = new Rect(headerRect.x, headerRect.y, EditorGUIUtility.labelWidth, headerRect.height);
            EditorGUI.LabelField(labelRect, label);

            if (GUI.Button(btnRect, typeName, EditorStyles.popup))
            {
                var menu = new GenericMenu();
                menu.AddItem(new GUIContent("(None)"), property.managedReferenceValue == null, () =>
                {
                    property.serializedObject.Update();
                    property.managedReferenceValue = null;
                    property.serializedObject.ApplyModifiedProperties();
                });
                foreach (var t in GetDerivedTypes())
                {
                    var captured = t;
                    bool current = property.managedReferenceValue != null && property.managedReferenceValue.GetType() == captured;
                    menu.AddItem(new GUIContent(captured.Name), current, () =>
                    {
                        property.serializedObject.Update();
                        property.managedReferenceValue = Activator.CreateInstance(captured);
                        property.serializedObject.ApplyModifiedProperties();
                    });
                }
                menu.ShowAsContext();
            }

            if (property.managedReferenceValue != null)
            {
                var bodyRect = new Rect(position.x, position.y + EditorGUIUtility.singleLineHeight + 2f, position.width, position.height - EditorGUIUtility.singleLineHeight - 2f);
                EditorGUI.PropertyField(bodyRect, property, new GUIContent(typeName), true);
            }
            EditorGUI.EndProperty();
        }
    }

    [CustomPropertyDrawer(typeof(Condition), true)]
    public sealed class ConditionReferenceDrawer : PolymorphicReferenceDrawer<Condition> { }

    [CustomPropertyDrawer(typeof(Effect), true)]
    public sealed class EffectReferenceDrawer : PolymorphicReferenceDrawer<Effect> { }

    [CustomPropertyDrawer(typeof(IFileValidator), true)]
    public sealed class FileValidatorReferenceDrawer : PolymorphicReferenceDrawer<IFileValidator> { }
}
