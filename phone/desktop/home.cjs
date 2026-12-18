const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
const {privateIP}=require('../gateway/rtc.cjs')()
// Read only. Ambiguous, routed virtual or non-/24 configurations use HTTPS.
module.exports=async function home(){
  const script="$ErrorActionPreference='Stop'; $up=@(Get-NetAdapter -Physical | Where-Object Status -eq Up | Select-Object -ExpandProperty ifIndex); Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceIndex -in $up -and $_.PrefixLength -eq 24 -and $_.AddressState -eq 'Preferred' } | Select-Object -ExpandProperty IPAddress"
  const exe=require('node:path').join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',script],{timeout:5000,windowsHide:true})
  const ips=stdout.trim().split(/\s+/)
  if(ips.length!==1||!privateIP(ips[0]))throw Error('Ambiguous')
  return {pc:ips[0],check:module.exports.check}
}
// Confirm Windows resolves the source through this physical interface without
// a gateway. No pings, discovery scans or modifications to neighbor tables.
module.exports.check=async function(pc,peer){
  if(![pc,peer].every(privateIP)||pc===peer)return false
  const script="$ErrorActionPreference='Stop'; $r=@(Find-NetRoute -RemoteIPAddress "+peer+"); $n=@($r | Where-Object NextHop -eq '0.0.0.0'); if($n.Count -ne 1){exit 2}; $i=$n[0].InterfaceIndex; if(!($r | Where-Object IPAddress -eq '"+pc+"')){exit 3}; if(!(Get-NetAdapter -Physical | Where-Object { $_.ifIndex -eq $i -and $_.Status -eq 'Up' })){exit 4}; $a=Get-NetNeighbor -InterfaceIndex $i -IPAddress "+peer+"; if($a.State -notin @('Reachable','Stale','Delay','Probe')){exit 5}; 'ok'"
  const exe=require('node:path').join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',script],{timeout:4000,windowsHide:true})
  return stdout.trim()==='ok'
}
