using System;
using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class ModuleManager : MonoBehaviour
    {
        GameContext ctx;
        public event Action<ModuleDef, bool> ModuleStateChanged;

        public void Initialize(GameContext context)
        {
            ctx = context;
            ctx.ModuleChanged += HandleModuleChanged;
        }

        void OnDestroy()
        {
            if (ctx != null) ctx.ModuleChanged -= HandleModuleChanged;
        }

        void HandleModuleChanged(ModuleDef mod, bool installed)
        {
            ModuleStateChanged?.Invoke(mod, installed);
        }

        public bool IsInstalled(string moduleId) => ctx != null && ctx.Loop.Modules.IsInstalled(moduleId);

        public List<ModuleDef> GetAllModules() =>
            ctx != null && ctx.Database != null ? ctx.Database.modules : new List<ModuleDef>();
    }
}
