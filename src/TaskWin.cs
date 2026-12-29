using System;using System.Text;using System.Runtime.InteropServices;
public class TaskWin {
 // The launcher, its shortcuts and the desktop app share this identity.
 // The notification service owns Programs\ChatGPT.lnk and can replace it.
 public const string AppId = "com.openai.codex";
 [DllImport("shell32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
 private static extern void SHChangeNotify(int change, uint flags, string path, IntPtr unused);
 public static void RefreshIcon(string path) {
  // SHCNE_UPDATEITEM, SHCNF_PATHW | SHCNF_FLUSHNOWAIT
  SHChangeNotify(0x2000, 0x2005, path, IntPtr.Zero);
 }
 public delegate bool CB(IntPtr h,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumWindows(CB cb,IntPtr l);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
 [DllImport("user32.dll")]public static extern IntPtr GetWindow(IntPtr h,int i);
 [DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")]public static extern int GetClassName(IntPtr h,StringBuilder s,int i);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]public static extern int GetApplicationUserModelId(IntPtr h,ref int n,StringBuilder s);
 [DllImport("shell32.dll")]static extern int SHGetPropertyStoreForWindow(IntPtr h,ref Guid guid,[MarshalAs(UnmanagedType.Interface)]out IStore s);
 [ComImport,Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]interface IStore{void Count(out uint n);void At(uint i,out Key k);void GetValue(ref Key k,out Prop p);void SetValue(ref Key k,ref Prop v);void Commit();}
 [StructLayout(LayoutKind.Sequential,Pack=4)]struct Key{public Guid fmt;public int pid;}
 [StructLayout(LayoutKind.Explicit,Size=24)]struct Prop{[FieldOffset(0)]public ushort vt;[FieldOffset(8)]public IntPtr ptr;}
 [DllImport("ole32.dll")]static extern int PropVariantClear(ref Prop value);
 static Key AppIdKey() {
  return new Key {fmt = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5};
 }
 static string ReadAppId(IStore store) {
  Key key = AppIdKey();
  Prop value;
  store.GetValue(ref key, out value);
  try { return value.vt == 31 ? Marshal.PtrToStringUni(value.ptr) : null; }
  finally { PropVariantClear(ref value); }
 }
 public static void Group(IntPtr h,int id){
  int pid;GetWindowThreadProcessId(h,out pid);if(id!=pid||GetWindow(h,4)!=IntPtr.Zero)throw new Exception("Window changed");
  Guid g=typeof(IStore).GUID;IStore store;Marshal.ThrowExceptionForHR(SHGetPropertyStoreForWindow(h,ref g,out store));
  try { SetAppId(store); }
  finally { Marshal.ReleaseComObject(store); }
 }

 public static void SetShortcutAppId(string path) {
  var link = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046")));
  try {
   var file = (System.Runtime.InteropServices.ComTypes.IPersistFile)link;
   file.Load(path, 2);
   if (SetAppId((IStore)link)) file.Save(path, true);
  } finally { Marshal.ReleaseComObject(link); }
 }

 private static bool SetAppId(IStore store) {
  if (ReadAppId(store) == AppId) return false;
  var key = AppIdKey();
  var value = new Prop {vt = 31, ptr = Marshal.StringToCoTaskMemUni(AppId)};
  try {
   store.SetValue(ref key, ref value);
   store.Commit();
   if (ReadAppId(store) != AppId) throw new InvalidOperationException("AppUserModelID mismatch");
   return true;
  } finally { Marshal.FreeCoTaskMem(value.ptr); }
 }

 public static string Info(int id){
 var ans=new StringBuilder();EnumWindows(delegate(IntPtr h,IntPtr l){int pid;GetWindowThreadProcessId(h,out pid);if(pid==id&&IsWindowVisible(h)){
 var s=new StringBuilder(256);GetClassName(h,s,256);ans.Append(h+" "+s+" owner="+GetWindow(h,4)+" ex="+GetWindowLong(h,-20).ToString("X"));Guid g=typeof(IStore).GUID;IStore store;
 if(SHGetPropertyStoreForWindow(h,ref g,out store)==0){
  try { ans.Append(" winAppId="+(ReadAppId(store) ?? "(none)")); }
  finally { Marshal.ReleaseComObject(store); }
 }ans.AppendLine();}return true;},IntPtr.Zero);return ans.ToString();}
}
