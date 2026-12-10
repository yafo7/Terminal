using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;

namespace TerminalOK.Examples.Editor
{
    public static class PreviewBuild
    {
        [MenuItem("Terminal OK/Examples/Build Windows Preview")]
        public static void Windows()
        {
            var scenes=new[]{"Example_Terminal","Example_Desktop","Example_World2D"};
            var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes=scenes.Select(name=>ExampleSceneBuilder.Scenes+"/"+name+".unity").ToArray(),
                target=BuildTarget.StandaloneWindows64,
                locationPathName="Build/Controls/TerminalOK.exe"
            });
            if(report.summary.result!=BuildResult.Succeeded)
                throw new System.InvalidOperationException("Preview build: "+report.summary.result);
        }
    }
}
