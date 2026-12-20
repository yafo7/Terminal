using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace TerminalOK.Game.Core
{
    public interface IFileValidator
    {
        bool Validate(string newContent, GameContext ctx);
    }

    [Serializable]
    public sealed class ExactMatchValidator : IFileValidator
    {
        public string expected;
        public bool ignoreCase = true;
        public bool ignoreWhitespace = true;

        public bool Validate(string newContent, GameContext ctx)
        {
            string a = Normalize(newContent);
            string b = Normalize(expected);
            return string.Equals(a, b, ignoreCase ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);
        }

        string Normalize(string s)
        {
            if (s == null) return "";
            s = s.Trim();
            if (!ignoreWhitespace) return s;
            return Regex.Replace(s, @"\s+", "");
        }
    }

    [Serializable]
    public sealed class ContainsAllValidator : IFileValidator
    {
        public List<string> tokens = new List<string>();
        public bool ignoreCase = true;

        public bool Validate(string newContent, GameContext ctx)
        {
            if (string.IsNullOrEmpty(newContent)) return false;
            var cmp = ignoreCase ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
            for (int i = 0; i < tokens.Count; i++)
            {
                if (string.IsNullOrEmpty(tokens[i])) continue;
                if (newContent.IndexOf(tokens[i], cmp) < 0) return false;
            }
            return true;
        }
    }

    [Serializable]
    public sealed class RegexValidator : IFileValidator
    {
        public string pattern;
        public bool ignoreCase = true;

        public bool Validate(string newContent, GameContext ctx)
        {
            if (string.IsNullOrEmpty(pattern) || newContent == null) return false;
            var opts = ignoreCase ? RegexOptions.IgnoreCase : RegexOptions.None;
            return Regex.IsMatch(newContent, pattern, opts);
        }
    }

    [Serializable]
    public sealed class KeyValueValidator : IFileValidator
    {
        public string key;
        public string expectedValue;
        public bool ignoreCase = true;

        public bool Validate(string newContent, GameContext ctx)
        {
            if (string.IsNullOrEmpty(newContent) || string.IsNullOrEmpty(key)) return false;
            var cmp = ignoreCase ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
            var lines = newContent.Replace("\r", "").Split('\n');
            for (int i = 0; i < lines.Length; i++)
            {
                string line = lines[i].Trim();
                int idx = line.IndexOf('=');
                if (idx <= 0) continue;
                string k = line.Substring(0, idx).Trim();
                string v = line.Substring(idx + 1).Trim();
                if (string.Equals(k, key.Trim(), cmp) && string.Equals(v, (expectedValue ?? "").Trim(), cmp))
                    return true;
            }
            return false;
        }
    }

    [Serializable]
    public sealed class AlwaysPassValidator : IFileValidator
    {
        public bool Validate(string newContent, GameContext ctx) => !string.IsNullOrWhiteSpace(newContent);
    }
}
