Shader "TerminalOK/Coastal Light"
{
    Properties {
        [PerRendererData] _MainTex ("Sprite", 2D) = "white" {}
        _Controls ("Color / precipitation / cold / hour", Vector) = (1,0,0,10)
        _Terrain ("Landscape", Float) = 1
        _Sun ("Sun", Float) = 0
        _CleanPanorama ("Unoccupied landscape", Float) = 0
        _PreviewCrop ("Preview vertical crop", Float) = 1
    }
    SubShader {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" "CanUseSpriteAtlas"="False" }
        Cull Off Lighting Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct app { float4 vertex:POSITION; float2 uv:TEXCOORD0; fixed4 color:COLOR; };
            struct vary { float4 position:SV_POSITION; float2 uv:TEXCOORD0; fixed4 color:COLOR; };
            sampler2D _MainTex;
            float4 _Controls;
            float _Terrain, _Sun, _PreviewCrop, _CleanPanorama;
            vary vert(app a) { vary o; o.position=UnityObjectToClipPos(a.vertex); o.uv=a.uv; o.color=a.color; return o; }
            float hash(float2 p) { return frac(sin(dot(p,float2(41.13,71.71)))*13577.51); }
            float precipitation(float2 uv, float snow, float scale, float seed)
            {
                float t=_Time.y;
                float2 p=uv*float2(95,48)*scale;
                p.x += lerp(-uv.y*19., sin(t*.8 + uv.y*6.)*.6, snow);
                p.y += t*lerp(24.,3.,snow)*scale;
                float2 cell=floor(p);
                float2 f=frac(p)-float2(.2+.6*hash(cell+seed),.5);
                float flake=step(abs(f.x),lerp(.043,.092,snow))*step(abs(f.y),lerp(.27,.092,snow));
                return flake*step(.83,hash(cell+seed+.45));
            }
            fixed4 frag(vary i):SV_Target
            {
                float2 uv=i.uv;
                uv.y=uv.y*_PreviewCrop+(1.-_PreviewCrop)*.34;
                float2 sampleUV=uv;
                // Restore the small occupied patch of jetty from its adjacent span.
                if (_Terrain>.5 && _CleanPanorama<.5 && uv.x>.370 && uv.x<.420 && uv.y>.192 && uv.y<.255)
                    sampleUV.x+=.258;
                // Only the reflected water below the path moves; the deck remains fixed for the actors.
                if (_CleanPanorama>.5 && _Terrain>.5 && _Controls.z<.5 && uv.y<.155) {
                    float depth=saturate((.155-uv.y)*12.);
                    sampleUV.x+=depth*(.0007+.0009*_Controls.y)*sin(95.*uv.y+_Time.y*(1.5+_Controls.y));
                }
                float4 c=tex2D(_MainTex,sampleUV)*i.color;
                float2 px=floor(uv*float2(840,472));
                float day=saturate(.5+.65*cos((_Controls.w-12.)*.261799));
                float dusk=1.-abs(2.*day-1.);
                float sun=_Sun*day;
                if (_Terrain>.5)
                {
                    float3 pigment=c.rgb;
                    #ifndef UNITY_COLORSPACE_GAMMA
                    pigment=LinearToGammaSpace(pigment);
                    #endif
                    float wetArea=_CleanPanorama>.5 ? step(uv.y,.16) : step(uv.y,.314)*max(step(.278,uv.x),step(uv.y,.105));
                    float water=wetArea*smoothstep(.25,.38,pigment.g-pigment.r)*(1.-smoothstep(.054,.095,abs(pigment.b-pigment.g)));
                    if (_Controls.z>.5 && water>.0)
                    {
                        float seam=step(.973,hash(float2(floor((px.x+px.y*2.)/43.),floor(px.y/2.))));
                        float fissure=step(.988,frac((px.x+abs(frac(px.y/53.)-.5)*51.)/115.))
                            *smoothstep(.50,.87,hash(floor(float2(px.x/91.,px.y/19.))));
                        float plate=hash(floor(float2(px.x/55.,px.y/7.)));
                        float3 ice=lerp(float3(.55,.76,.76),float3(.89,.94,.84),plate*.35+seam*.62);
                        c.rgb=lerp(c.rgb,ice-fissure*.14,water*.92);
                    }
                    else if (water>.1)
                        c.rgb+=water*.027*step(.92,hash(floor(px/float2(15,2))))*sin(_Time.y*2.+px.y);
                    if (sun>.0) c.rgb=lerp(c.rgb,c.rgb*float3(1.06,1.005,.91)+.023,sun);
                    if (_Controls.y>.5) {
                        c.rgb=lerp(c.rgb,c.rgb*float3(.78,.84,.88)+float3(.016,.022,.025),1.);
                        float drops=max(precipitation(uv,_Controls.z,1.,2.),precipitation(uv,_Controls.z,.68,19.)*.7);
                        c.rgb=lerp(c.rgb,float3(.89,.96,.94),drops*lerp(.40,.85,_Controls.z));
                    }
                }
                float3 moonlight=_CleanPanorama>.5 ? float3(.072,.155,.34) : float3(.32,.46,.62);
                c.rgb*=lerp(moonlight,float3(1.,1.,1.),day);
                c.rgb+=dusk*float3(.068,.016,-.025);
                float luma=dot(c.rgb,float3(.24,.65,.11));
                c.rgb=lerp(luma.xxx,c.rgb,_Controls.x);
                return c;
            }
            ENDCG
        }
    }
}
