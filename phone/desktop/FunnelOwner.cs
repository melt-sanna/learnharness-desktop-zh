using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;

internal static class FunnelOwner {
  [StructLayout(LayoutKind.Sequential)]
  struct Basic { public long processTime, jobTime; public uint flags; public UIntPtr minimum,maximum; public uint processes; public UIntPtr affinity; public uint priority, scheduler; }
  [StructLayout(LayoutKind.Sequential)]
  struct Limits { public Basic basic; public ulong a,b,c,d,e,f; public UIntPtr processMemory,jobMemory,peakProcess,peakJob; }
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int type,ref Limits limits,int size);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
  static void Need(bool ok){if(!ok)throw new InvalidOperationException();}
  static void Private(string path) {
    Need(Path.IsPathRooted(path)&&Path.GetFullPath(path)==path);
    var sid=WindowsIdentity.GetCurrent().User;
    for(var p=Directory.GetParent(path);p!=null;p=p.Parent)Need((p.Attributes&FileAttributes.ReparsePoint)==0);
    if(!Directory.Exists(path)){
      var acl=new DirectorySecurity();
      acl.SetOwner(sid);
      acl.SetAccessRuleProtection(true,false);
      acl.AddAccessRule(new FileSystemAccessRule(sid,FileSystemRights.FullControl,InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit,PropagationFlags.None,AccessControlType.Allow));
      Directory.CreateDirectory(path,acl);
    }
    Need((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0);
    var security=Directory.GetAccessControl(path);
    var rules=security.GetAccessRules(true,true,typeof(SecurityIdentifier));
    Need(security.AreAccessRulesProtected&&sid.Equals(security.GetOwner(typeof(SecurityIdentifier)))&&rules.Count==1);
    var rule=(FileSystemAccessRule)rules[0];
    Need(sid.Equals(rule.IdentityReference)&&rule.FileSystemRights==FileSystemRights.FullControl&&rule.AccessControlType==AccessControlType.Allow);
  }
  static int Main(string[] args){
    try{
      Need(args.Length==2);
      if(args[0]=="init"){Private(args[1]);return 0;}
      int port=int.Parse(args[1]);
      Need(args[0]=="serve"&&port>1024&&port<=65535&&port.ToString()==args[1]);
      // Join before creating the CLI. Its lifetime is bounded even if the desktop crashes.
      var job=CreateJobObject(IntPtr.Zero,null);
      var limits=new Limits();limits.basic.flags=0x2000;
      Need(job!=IntPtr.Zero&&SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(typeof(Limits))));
      Need(AssignProcessToJobObject(job,Process.GetCurrentProcess().Handle));
      var start=new ProcessStartInfo(@"C:\Program Files\Tailscale\tailscale.exe",
        "funnel --https=8443 http://127.0.0.1:"+port) {
          CreateNoWindow=true,UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
          WorkingDirectory=Environment.SystemDirectory
      };
      using(var p=Process.Start(start)){
        p.StandardInput.Close();
        p.BeginOutputReadLine();p.BeginErrorReadLine();
        var pipe=new Thread(()=>{try{Console.ReadLine();}catch{} Environment.Exit(0);});
        pipe.IsBackground=true;pipe.Start();
        p.WaitForExit();return 3;
      }
    }catch{return 2;}
  }
}
