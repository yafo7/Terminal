using UnityEngine;

namespace TerminalOK.Examples
{
    // Keeps an overlay (TV bezel, hints, light) fixed in front of the camera while it belongs to one body.
    public sealed class CameraAnchor : MonoBehaviour
    {
        public Camera view;
        public Vector3 offset = new Vector3(0, 0, 10);
        void LateUpdate() { if (view) transform.position = view.transform.position + offset; }
    }
}
