#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Telefonun kullandığı DNS sunucuları. libresolv'un C yapıları Swift'ten okunamadığı için Objective-C.
@interface SSDnsServers : NSObject
+ (NSArray<NSString *> *)current;
@end

NS_ASSUME_NONNULL_END
