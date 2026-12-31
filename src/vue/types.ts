/** What the API returns. The shapes are the contract between server and page. */
export interface Article {
  id: string;
  path: string;
  title: string;
  subtitle: string;
  category: string;
  date: string;
  iso: string;
  author: string;
  authorImage: string;
  tags: string[];
  image: string;
  excerpt: string;
  featured: boolean;
  slider: boolean;
  special: boolean;
  minutes: number;
  views: number;
}

export interface ArticleDetail extends Article {
  content: string;
  seoDescription: string;
}

/** Editorial article shape used only by the authenticated Studio API. */
export interface StudioArticle {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  content: string;
  category: string;
  categorySlug: string;
  author: string;
  authorImage: string;
  tags: string[];
  slug: string;
  path: string;
  publishedDate: string;
  createdAt: string;
  seoDescription: string;
  status: string;
  featured: boolean;
  slider: boolean;
  special: boolean;
  views: number;
  minutes: number;
}

export interface StudioArticleList { items: StudioArticle[]; total: number }

export interface StudioArticleUpdate {
  title?: string;
  subtitle?: string | null;
  image?: string | null;
  content?: string;
  category?: string | null;
  categorySlug?: string | null;
  author?: string | null;
  authorImage?: string | null;
  tags?: string[];
  slug?: string | null;
  publishedDate?: string | null;
  seoDescription?: string | null;
  status?: string;
  featured?: boolean;
  slider?: boolean;
  special?: boolean;
}

export interface CategoryCount { name: string; slug: string; count: number }
export interface AuthorCount { name: string; image: string; count: number }
export interface Book {
  id: string; title: string; published: string; cover: string; file: string;
  author: string; pages: number; category: string; description: string;
}
export interface Track {
  id: string; title: string; artist: string; album: string; genre: string; audio: string;
  image: string; duration: number; lyrics: string; video: string; loves: number; views: number;
}
export interface Comment {
  id: string; name: string; text: string; date: string; picture: string; address: string;
  userId?: string; status?: string; deleted?: boolean;
}

export interface SiteSettings {
  site_title: string; site_description: string; logo_url: string; site_tagline: string;
  facebook_url: string; youtube_url: string; whatsapp_url: string; contact_email: string;
}

export interface GalleryItem {
  id: string; title: string; description: string; image: string; category: string;
}
export interface VideoItem {
  id: string; title: string; url: string; platform: string; description: string; thumbnail: string;
}
export interface IssueSummary { year: number; label: string; count: number }

export interface HomePayload {
  sliders: Article[];
  featured: Article[];
  latest: Article[];
  special: Article[];
  categories: CategoryCount[];
  authors: AuthorCount[];
  books: Book[];
  galleries: GalleryItem[];
  videos: VideoItem[];
  music: Track[];
  settings: SiteSettings | null;
}

export interface ArticleList { items: Article[]; total: number; page: number; pages: number }

export interface AuthorProfile {
  id: string; name: string; role: string; image: string; bio: string; verified: boolean; location: string; count: number;
}

export interface ForumCategory { id: string; slug: string; title: string; description: string; locked: boolean }
export interface Discussion {
  id: string; categoryId: string; title: string; excerpt: string; image: string; author: string; official: boolean;
  views: number; replies: number; lastReplyAt: string; createdAt: string;
}
export interface ForumPayload { categories: ForumCategory[]; discussions: Discussion[] }
export interface Reply { id: string; body: string; author: string; official: boolean; createdAt: string; parentId: string; date: string }
export interface Topic {
  id: string; title: string; body: string; excerpt: string; image: string; author: string; official: boolean; views: number; createdAt: string; replies: Reply[];
}
