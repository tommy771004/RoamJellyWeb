const DESTINATION_IMAGES: Array<{ keywords: string[]; url: string }> = [
  {
    keywords: ["台北", "taipei"],
    url: "https://images.unsplash.com/photo-1470004914212-05527e49370b?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["九份", "jiufen"],
    url: "https://images.unsplash.com/photo-1728835804487-db019450bb07?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["太魯閣", "taroko", "花蓮", "hualien"],
    url: "https://images.unsplash.com/photo-1723389078089-b6705d29b6d8?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["日月潭", "sun moon lake"],
    url: "https://images.unsplash.com/photo-1559467709-7bc252b5400a?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["台南", "tainan"],
    url: "https://images.unsplash.com/photo-1674905503994-7bbf5fce52ab?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["高雄", "kaohsiung"],
    url: "https://images.unsplash.com/photo-1677607221983-630ffb5ea1d8?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["墾丁", "kenting"],
    url: "https://images.unsplash.com/photo-1664373968052-85f7d6d74ec7?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["清境", "cingjing", "合歡", "hehuanshan"],
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["台東", "taitung", "池上", "chishang"],
    url: "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["淡水", "tamsui"],
    url: "https://images.unsplash.com/photo-1727313529821-4e9976a69e1d?w=800&auto=format&fit=crop",
  },
  {
    keywords: [
      "日本",
      "japan",
      "東京",
      "tokyo",
      "大阪",
      "osaka",
      "京都",
      "kyoto",
    ],
    url: "https://images.unsplash.com/photo-1542051841857-5f90071e7989?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["韓國", "korea", "首爾", "seoul"],
    url: "https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800&auto=format&fit=crop",
  },
  {
    keywords: ["泰國", "thailand", "曼谷", "bangkok"],
    url: "https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=800&auto=format&fit=crop",
  },
];

export const DEFAULT_TRIP_IMAGE =
  "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&auto=format&fit=crop";

/** Picks a representative cover image URL for a destination, by keyword match. */
export function getTripCoverImage(destination: string): string {
  if (!destination) return DEFAULT_TRIP_IMAGE;
  const lower = destination.toLowerCase();
  for (const entry of DESTINATION_IMAGES) {
    if (entry.keywords.some((k) => lower.includes(k))) return entry.url;
  }
  return DEFAULT_TRIP_IMAGE;
}
