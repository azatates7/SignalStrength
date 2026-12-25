Pod::Spec.new do |s|
  s.name           = 'SignalStrengthNative'
  s.version        = '1.0.0'
  s.summary        = 'Sinyal Ölçer yerel modülü (iOS)'
  s.description    = 'Ağ bilgisi, ping, DNS ve yerel ağ ölçümleri'
  s.license        = 'MIT'
  s.author         = 'Azat Ateş'
  s.homepage       = 'https://azatates.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.libraries      = 'resolv' # DNS sunucularını okumak için (DnsServers.m)

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
