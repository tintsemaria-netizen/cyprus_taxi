import { pointInPolygon } from '@/lib/geo';
import { DEFAULT_SETTINGS } from '@/lib/settings';
console.log('ECN in default service area:', pointInPolygon({ lat: 35.1547, lng: 33.4961 }, DEFAULT_SETTINGS.serviceAreaPolygon));
