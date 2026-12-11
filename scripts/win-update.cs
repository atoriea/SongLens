using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Threading;

internal static class SongLensUpdater
{
    private static bool WaitForExit(int pid)
    {
        try
        {
            using (var process = Process.GetProcessById(pid))
                return process.WaitForExit(60000);
        }
        catch (ArgumentException)
        {
            return true;
        }
    }

    private static void StartSongLens(string target)
    {
        using (var process = Process.Start(new ProcessStartInfo(target)
        {
            WorkingDirectory = Path.GetDirectoryName(target),
            UseShellExecute = false,
        })) { }
    }

    private static int Main(string[] args)
    {
        int pid;
        if (args.Length != 6 || !Int32.TryParse(args[0], out pid) || pid <= 0) return 1;
        string target = args[1], stage = args[2], report = args[3], digest = args[5];
        bool restart = args[4] == "1";
        if (!String.Equals(Path.GetDirectoryName(target), Path.GetDirectoryName(stage), StringComparison.OrdinalIgnoreCase)
            || !Path.GetFileName(stage).StartsWith(".songlens-update-", StringComparison.Ordinal)) return 1;
        string next = Path.Combine(stage, "update.exe"), backup = Path.Combine(stage, "previous.exe");
        bool exited = false, preserveBackup = false;

        try
        {
            exited = WaitForExit(pid);
            if (!exited) throw new IOException("SongLens did not quit");
            using (var file = File.OpenRead(next))
            using (var sha = SHA256.Create())
            {
                string hash = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
                if (!hash.Equals(digest, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Staged update failed integrity verification");
            }
            // The portable launcher may hold the EXE open briefly after Electron quits.
            DateTime deadline = DateTime.UtcNow.AddSeconds(30);
            while (true)
            {
                try
                {
                    File.Replace(next, target, backup);
                    break;
                }
                catch (IOException)
                {
                    if (DateTime.UtcNow >= deadline || File.Exists(backup)) throw;
                    Thread.Sleep(250);
                }
            }
            if (restart) StartSongLens(target);
            return 0;
        }
        catch
        {
            try { File.WriteAllText(report, "failed"); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            try
            {
                if (File.Exists(backup))
                {
                    preserveBackup = true;
                    if (File.Exists(target)) File.Replace(backup, target, null);
                    else File.Move(backup, target);
                    preserveBackup = false;
                }
                if (restart && exited) StartSongLens(target);
            }
            catch { }
            return 1;
        }
        finally
        {
            if (!preserveBackup)
            {
                try
                {
                    File.Delete(next);
                    File.Delete(backup);
                    Directory.Delete(stage);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
    }
}
