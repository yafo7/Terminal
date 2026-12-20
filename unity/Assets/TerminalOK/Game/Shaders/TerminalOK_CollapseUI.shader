Shader "TerminalOK/CollapseUI"
{
    Properties
    {
        [PerRendererData] _MainTex ("Sprite Texture", 2D) = "white" {}
        _Color ("Tint", Color) = (1,1,1,1)
        _Collapse ("Collapse", Range(0, 1)) = 0
        _Freeze ("Freeze", Range(0, 1)) = 0
        _GlitchBlock ("Glitch Block (px)", Float) = 8
        _MaskTex ("Collapse Mask", 2D) = "white" {}
        _NoiseTex ("Noise Texture", 2D) = "gray" {}
        _EdgeColor ("Edge Color", Color) = (0.86, 0.96, 1, 1)
        _StencilComp ("Stencil Comparison", Float) = 8
        _Stencil ("Stencil ID", Float) = 0
        _StencilOp ("Stencil Operation", Float) = 0
        _StencilWriteMask ("Stencil Write Mask", Float) = 255
        _StencilReadMask ("Stencil Read Mask", Float) = 255
        _ColorMask ("Color Mask", Float) = 15
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "IgnoreProjector"="True" "RenderType"="Transparent" "PreviewType"="Plane" "CanUseSpriteAtlas"="True" }
        Stencil { Ref [_Stencil] Comp [_StencilComp] Pass [_StencilOp] ReadMask [_StencilReadMask] WriteMask [_StencilWriteMask] }
        Cull Off
        Lighting Off
        ZWrite Off
        ZTest [unity_GUIZTestMode]
        Blend SrcAlpha OneMinusSrcAlpha
        ColorMask [_ColorMask]

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            struct appdata { float4 vertex : POSITION; float4 color : COLOR; float2 uv : TEXCOORD0; };
            struct v2f { float4 vertex : SV_POSITION; fixed4 color : COLOR; float2 uv : TEXCOORD0; };

            sampler2D _MainTex;
            sampler2D _MaskTex;
            sampler2D _NoiseTex;
            fixed4 _Color;
            float _Collapse;
            float _Freeze;
            float _GlitchBlock;
            fixed4 _EdgeColor;

            v2f vert(appdata v)
            {
                v2f o;
                o.vertex = UnityObjectToClipPos(v.vertex);
                o.uv = v.uv;
                o.color = v.color * _Color;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float mask = tex2D(_MaskTex, i.uv).r;
                float eff = saturate(_Collapse * mask);

                float2 uv = i.uv;
                if (eff > 0.01)
                {
                    float blockScale = max(4.0, 256.0 / max(1.0, _GlitchBlock));
                    float row = floor(uv.y * blockScale) / blockScale;
                    float n = tex2D(_NoiseTex, float2(row * 2.7, eff * 0.8)).r;
                    uv.x += (n - 0.5) * 2.0 * step(0.6, n) * eff * 0.035;
                }

                fixed4 col = tex2D(_MainTex, uv) * i.color;
                if (_Freeze > 0.5 && mask > 0.1)
                {
                    float luma = dot(col.rgb, float3(0.299, 0.587, 0.114));
                    col.rgb = lerp(col.rgb, float3(luma, luma, luma), 0.4 * mask);
                }

                if (eff > 0.001)
                {
                    float noise = tex2D(_NoiseTex, uv * 4.0).r;
                    float cutoff = eff * 1.05;
                    if (noise < cutoff) discard;
                    float edge = smoothstep(cutoff, cutoff + 0.08, noise);
                    col.rgb = lerp(_EdgeColor.rgb, col.rgb, edge);
                }
                return col;
            }
            ENDCG
        }
    }
}
