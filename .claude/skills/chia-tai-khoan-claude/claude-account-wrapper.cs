// Wrapper for the Claude Code IDE extension (claudeCode.claudeProcessWrapper).
// The extension runs: claude-account-wrapper.exe <real claude.exe> <args...>  with cwd = workspace folder.
// This picks CLAUDE_CONFIG_DIR from accounts.txt based on cwd, then runs the real claude.exe.
// Built by setup.ps1 with the csc.exe that ships with .NET Framework 4 on Windows.
// accounts.txt values may use %ENV_VARS% (e.g. %USERPROFILE%\.claude-b).
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

static class Program
{
    static int Main(string[] args)
    {
        if (args.Length < 1)
        {
            Console.Error.WriteLine("usage: claude-account-wrapper.exe <claude.exe> [args...]");
            return 2;
        }

        string baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string cwd = Environment.CurrentDirectory;
        string configDir = ResolveConfigDir(Path.Combine(baseDir, "accounts.txt"), cwd);

        // Normally args[0] is the extension's bundled claude.exe. If it is not an existing .exe
        // (extension passed no binary), fall back to claude.exe on PATH and forward every arg.
        bool hasExe = args[0].EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && File.Exists(args[0]);
        int first = hasExe ? 1 : 0;
        var psi = new ProcessStartInfo(hasExe ? args[0] : "claude.exe") { UseShellExecute = false };
        var sb = new StringBuilder();
        for (int i = first; i < args.Length; i++)
        {
            if (i > first) sb.Append(' ');
            sb.Append(Quote(args[i]));
        }
        psi.Arguments = sb.ToString();
        psi.WorkingDirectory = cwd;
        // null: no rule matched -> leave the inherited environment untouched.
        // "":   account A -> run without CLAUDE_CONFIG_DIR (default ~/.claude).
        // path: run with CLAUDE_CONFIG_DIR = path.
        if (configDir == "") psi.EnvironmentVariables.Remove("CLAUDE_CONFIG_DIR");
        else if (configDir != null) psi.EnvironmentVariables["CLAUDE_CONFIG_DIR"] = configDir;

        Log(baseDir, cwd, configDir);

        IntPtr job = CreateKillOnCloseJob();
        using (var p = Process.Start(psi))
        {
            if (job != IntPtr.Zero) AssignProcessToJobObject(job, p.Handle);
            p.WaitForExit();
            return p.ExitCode;
        }
    }

    // accounts.txt lines: "<folder> = <value>", plus an optional "* = <value>" for every other folder.
    // value "A" (or legacy "default") = account A; anything else = a config dir (%ENV% expanded).
    // Returns "" for account A, a path for a config dir, or null when nothing matches.
    static string ResolveConfigDir(string mapFile, string cwd)
    {
        if (!File.Exists(mapFile)) return null;
        string dir = Norm(cwd);
        string best = null; int bestLen = -1;
        string fallback = null;
        foreach (string raw in File.ReadAllLines(mapFile, Encoding.UTF8))
        {
            string line = raw.Trim();
            if (line.Length == 0 || line.StartsWith("#")) continue;
            int eq = line.IndexOf('=');
            if (eq <= 0) continue;
            string key = line.Substring(0, eq).Trim();
            string value = line.Substring(eq + 1).Trim();
            if (key == "*") { fallback = value; continue; }
            string prefix = Norm(key);
            bool match = dir.Equals(prefix, StringComparison.OrdinalIgnoreCase)
                      || dir.StartsWith(prefix + "\\", StringComparison.OrdinalIgnoreCase);
            if (match && prefix.Length > bestLen) { best = value; bestLen = prefix.Length; }
        }
        string chosen = best ?? fallback;
        if (chosen == null) return null;
        if (chosen.Equals("A", StringComparison.OrdinalIgnoreCase) || chosen.Equals("default", StringComparison.OrdinalIgnoreCase)) return "";
        return Environment.ExpandEnvironmentVariables(chosen);
    }

    static string Norm(string p)
    {
        try { p = Path.GetFullPath(p); } catch { }
        return p.TrimEnd('\\', '/');
    }

    static void Log(string baseDir, string cwd, string configDir)
    {
        try
        {
            File.AppendAllText(Path.Combine(baseDir, "wrapper.log"),
                DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  cwd=" + cwd +
                "  CLAUDE_CONFIG_DIR=" + (configDir == null ? "(unchanged)" : configDir == "" ? "(account A, ~/.claude)" : configDir) + Environment.NewLine,
                Encoding.UTF8);
        }
        catch { }
    }

    // Windows command-line quoting compatible with CommandLineToArgvW.
    static string Quote(string a)
    {
        if (a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '\n', '\v', '"' }) < 0) return a;
        var sb = new StringBuilder("\"");
        int i = 0;
        while (i < a.Length)
        {
            int bs = 0;
            while (i < a.Length && a[i] == '\\') { bs++; i++; }
            if (i == a.Length) { sb.Append('\\', bs * 2); break; }
            if (a[i] == '"') { sb.Append('\\', bs * 2 + 1); sb.Append('"'); }
            else { sb.Append('\\', bs); sb.Append(a[i]); }
            i++;
        }
        sb.Append('"');
        return sb.ToString();
    }

    // Job object so the child claude.exe dies when this wrapper is killed.
    static IntPtr CreateKillOnCloseJob()
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) return IntPtr.Zero;
        var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
        info.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        int len = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
        IntPtr ptr = Marshal.AllocHGlobal(len);
        try
        {
            Marshal.StructureToPtr(info, ptr, false);
            if (!SetInformationJobObject(job, 9 /* JobObjectExtendedLimitInformation */, ptr, (uint)len))
                return IntPtr.Zero;
        }
        finally { Marshal.FreeHGlobal(ptr); }
        return job;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr CreateJobObject(IntPtr a, string name);
    [DllImport("kernel32.dll")]
    static extern bool SetInformationJobObject(IntPtr job, int infoClass, IntPtr info, uint len);
    [DllImport("kernel32.dll")]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

    [StructLayout(LayoutKind.Sequential)]
    struct JOBOBJECT_BASIC_LIMIT_INFORMATION
    {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct IO_COUNTERS
    {
        public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount,
                     ReadTransferCount, WriteTransferCount, OtherTransferCount;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    {
        public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
        public IO_COUNTERS IoInfo;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
}
