using UnityEngine;
namespace TerminalOK.Examples
{
    public sealed class CoastCat : MonoBehaviour
    {
        public SpriteRenderer body;
        public Sprite[] frames;
        public Camera view;
        public SpriteRenderer panorama;
        public float stride = 2.65f, leap = 4.4f, gravity = 12, lookDistance = .86f;
        public float hoursPerSecond = .18f;
        public ExampleSceneLink desktop;
        public IslandWish wish;
        float deck, elevation, fallSpeed, gait, look, gaze;
        bool facingLeft;
        void Start()
        {
            deck = transform.position.y;
            WorkbenchSession.Arrive(transform.position.x);
            facingLeft = WorkbenchSession.CatLeft;
            transform.position = new Vector3(WorkbenchSession.CatX, deck, 0);
            Frame(0, false, false, 0);
        }
        void Update()
        {
            if (wish && wish.Paused) return;
            if (!WorldInput.Active) { Frame(0, false, false, 0); return; }
            float horizontal = (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) ? 1 : 0)
                - (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) ? 1 : 0);
            float vertical = (Input.GetKey(KeyCode.W) ? 1 : 0) - (Input.GetKey(KeyCode.S) ? 1 : 0);
            Frame(horizontal, Input.GetKeyDown(KeyCode.Space), !wish && Input.GetKeyDown(KeyCode.Escape), vertical);
        }
        public void Frame(float horizontal, bool jump, bool leave, float vertical)
        {
            float dt = Time.deltaTime;
            Bounds bounds = panorama.bounds;
            float next = transform.position.x + horizontal * stride * dt;
            float x = wish ? wish.Limit(next) : Mathf.Clamp(next, bounds.min.x + .32f, bounds.max.x - .32f);
            if (wish) panorama = wish.RoomAt(x);
            if (horizontal != 0) facingLeft = horizontal < 0;
            if (elevation <= 0 && jump) fallSpeed = leap;
            fallSpeed -= gravity * dt;
            elevation = Mathf.Max(0, elevation + fallSpeed * dt);
            if (elevation == 0) fallSpeed = 0;
            transform.position = new Vector3(x, deck + elevation, 0);
            body.flipX = facingLeft;
            gait += dt * 9 * Mathf.Abs(horizontal);
            body.sprite = frames[elevation > 0 ? (fallSpeed > 0 ? 5 : 6) : horizontal != 0 ? 1 + (int)gait % 4 : 0];
            look = Mathf.Lerp(look, vertical * lookDistance, 1 - Mathf.Exp(-8 * dt));
            gaze = Mathf.Lerp(gaze, facingLeft ? -.55f : .55f, 1 - Mathf.Exp(-5 * dt));
            FitCamera();
            WorkbenchSession.Advance(dt, hoursPerSecond, x, facingLeft);
            if (leave) { WorkbenchSession.Remember(); desktop.Open(); }
        }
        public void FitCamera()
        {
            Bounds bounds = panorama.bounds;
            bool pov = WorldHost.Instance != null;
            // Inside a Seeing video call, frame closer at Cat's eye height with forward gaze and gentle walking bob.
            float half = Mathf.Min(bounds.extents.y * (pov ? .48f : .73f), bounds.extents.x / view.aspect);
            view.orthographicSize = half;
            float width = half * view.aspect;
            float bob = pov && elevation <= 0 ? Mathf.Abs(Mathf.Sin(gait * 1.4f)) * .035f : 0;
            float targetX = transform.position.x + (pov ? gaze : 0);
            float cx = Mathf.Clamp(targetX, bounds.center.x - Mathf.Max(0, bounds.extents.x - width), bounds.center.x + Mathf.Max(0, bounds.extents.x - width));
            float cy = Mathf.Clamp(deck + half * (pov ? .44f : .53f) + look * (pov ? 1.1f : 1f) + elevation * (pov ? .35f : .20f) + bob, bounds.min.y + half, bounds.max.y - half);
            view.transform.position = new Vector3(cx, cy, view.transform.position.z);
        }
    }
}
