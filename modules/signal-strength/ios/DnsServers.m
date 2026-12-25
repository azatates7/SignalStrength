#import "DnsServers.h"
#import <arpa/inet.h>
#import <netdb.h>
#import <netinet/in.h>
#import <resolv.h>

@implementation SSDnsServers

+ (NSArray<NSString *> *)current {
  NSMutableArray<NSString *> *out = [NSMutableArray array];
  struct __res_state state;
  memset(&state, 0, sizeof(state));
  if (res_ninit(&state) != 0) return out;
  union res_sockaddr_union servers[MAXNS];
  int count = res_getservers(&state, servers, MAXNS);
  for (int i = 0; i < count; i++) {
    char text[INET6_ADDRSTRLEN] = {0};
    const char *ok = NULL;
    if (servers[i].sin.sin_family == AF_INET) {
      ok = inet_ntop(AF_INET, &servers[i].sin.sin_addr, text, sizeof(text));
    } else if (servers[i].sin6.sin6_family == AF_INET6) {
      ok = inet_ntop(AF_INET6, &servers[i].sin6.sin6_addr, text, sizeof(text));
    }
    if (!ok) continue;
    NSString *address = [NSString stringWithUTF8String:text];
    if (address && ![out containsObject:address]) [out addObject:address];
  }
  res_ndestroy(&state);
  return out;
}

@end
