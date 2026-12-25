// Konum izni (yalnızca Wi-Fi adını ve baz istasyonunu göstermek için; kullanıcı dokununca istenir).
// Android: PermissionsAndroid · iOS: yerel modül.
import { PermissionsAndroid, Platform } from 'react-native';
import SignalStrength from '../modules/signal-strength';

export const IS_IOS = Platform.OS === 'ios';

export type LocationPermission = 'granted' | 'undetermined' | 'denied' | 'blocked'; // blocked: yalnızca ayarlardan açılabilir

export async function checkLocation(): Promise<LocationPermission> {
  if (IS_IOS) return SignalStrength?.getLocationPermission?.() ?? 'undetermined';
  return (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)) ? 'granted' : 'undetermined';
}

export async function requestLocation(): Promise<LocationPermission> {
  if (IS_IOS) return (await SignalStrength?.requestLocationPermission?.()) ?? 'denied';
  const { ACCESS_FINE_LOCATION: fine, ACCESS_COARSE_LOCATION: coarse } = PermissionsAndroid.PERMISSIONS;
  const r = (await PermissionsAndroid.requestMultiple([fine, coarse]))[fine];
  if (r === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
  return r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}
