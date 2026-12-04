// Well-known Dhaka places for the "How Far?" game. Coordinates are approximate centres of each place
// (to about 200 m); the game measures the straight line between the two pins it shows, so it is always
// consistent with the map.

export type Place = { name: string; lat: number; lng: number }

export const DHAKA_PLACES: Place[] = [
  { name: 'AIUB, Kuratoli', lat: 23.8223, lng: 90.4273 },
  { name: 'Shahjalal Airport', lat: 23.8433, lng: 90.3978 },
  { name: 'Kamalapur Railway Station', lat: 23.732, lng: 90.426 },
  { name: 'Sadarghat launch terminal', lat: 23.7058, lng: 90.4075 },
  { name: 'Lalbagh Fort', lat: 23.719, lng: 90.3882 },
  { name: 'Ahsan Manzil', lat: 23.7086, lng: 90.4061 },
  { name: 'National Parliament House', lat: 23.7626, lng: 90.3786 },
  { name: 'Central Shaheed Minar', lat: 23.727, lng: 90.3984 },
  { name: 'Shahbag', lat: 23.7381, lng: 90.3958 },
  { name: 'Gulshan 1 circle', lat: 23.7806, lng: 90.4166 },
  { name: 'Gulshan 2 circle', lat: 23.7949, lng: 90.4143 },
  { name: 'Banani Road 11', lat: 23.7937, lng: 90.404 },
  { name: 'Mohakhali bus terminal', lat: 23.779, lng: 90.4005 },
  { name: 'Farmgate', lat: 23.757, lng: 90.3897 },
  { name: 'Dhanmondi Lake', lat: 23.7465, lng: 90.377 },
  { name: 'New Market', lat: 23.733, lng: 90.385 },
  { name: 'Mirpur 10 circle', lat: 23.8069, lng: 90.3687 },
  { name: 'Mirpur cricket stadium', lat: 23.807, lng: 90.3637 },
  { name: 'Dhaka Zoo', lat: 23.8105, lng: 90.3465 },
  { name: 'Uttara House Building', lat: 23.8745, lng: 90.4005 },
  { name: 'Motijheel Shapla Chattar', lat: 23.7275, lng: 90.418 },
  { name: 'Gabtoli bus terminal', lat: 23.7835, lng: 90.344 },
  { name: 'Jatrabari', lat: 23.7104, lng: 90.4347 },
  { name: 'Notun Bazar, Badda', lat: 23.798, lng: 90.4237 },
  { name: 'Kuril Bishwa Road', lat: 23.8191, lng: 90.4205 },
  { name: 'Mohammadpur Town Hall', lat: 23.759, lng: 90.362 },
  { name: 'Kawran Bazar', lat: 23.751, lng: 90.393 },
  { name: 'Science Lab', lat: 23.7385, lng: 90.3835 },
  { name: 'Agargaon', lat: 23.7779, lng: 90.3753 },
  { name: 'Rampura TV Centre', lat: 23.7612, lng: 90.4227 },
  { name: 'Hatirjheel', lat: 23.7621, lng: 90.4128 },
]
