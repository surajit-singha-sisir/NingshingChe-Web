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

export interface StudioImageMeta {
  mime?: string;
  size?: number;
  filename?: string;
  provider?: string;
  display_url?: string;
  uploaded_at?: string | null;
  [key: string]: unknown;
}

export interface StudioInlineMedia {
  url: string;
  display_url?: string;
  delete_url?: string;
  filename?: string;
  size?: number;
  mime?: string;
  provider?: string;
  uploaded_at?: string | null;
  [key: string]: unknown;
}

/** Editorial article shape used only by the authenticated Studio API. */
export interface StudioArticle {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  imgbbDeleteUrl: string;
  imageMeta: StudioImageMeta;
  inlineMedia: StudioInlineMedia[];
  content: string;
  category: string;
  categorySlug: string;
  categoryId: string;
  author: string;
  authorImage: string;
  authorId: string;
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

/** A reader submission uses the article editor shape plus contributor metadata. */
export interface StudioUserArticle extends StudioArticle {
  contentTitle: string;
  writerName: string;
  writerDesignation: string;
  writerEmail: string;
  writerFacebook: string;
  designation: string;
  address: string;
  phone: string;
  writerProfileImage: string;
  writerProfileDeleteUrl: string;
  writerProfileMeta: StudioImageMeta;
  reviewedAt: string;
  convertedBlogId: string;
  userId: string;
  updatedAt: string;
  seoTitle: string;
}
export interface StudioUserArticleList { items: StudioUserArticle[]; total: number }
export interface StudioTagList { items: { tag: string; count: number }[]; total: number }
export interface StudioCategoryOption { id: string; title: string; slug: string; thumbnail: string }
export interface StudioCategory extends StudioCategoryOption { subTitle: string; iconName: string }
export interface StudioCategoryList { items: StudioCategory[]; total: number }
export interface StudioCategoryUpdate {
  title?: string;
  slug?: string;
  subTitle?: string;
  iconName?: string;
  thumbnail?: string;
}
export interface StudioCategoryInput extends StudioCategoryUpdate { title: string }
export interface StudioArticleOptions {
  categories: StudioCategoryOption[];
  authors: { id: string; title: string; image: string }[];
  canManageCategories?: boolean;
}

export type StudioBookFileProvider = 'url' | 'supabase-storage';
export interface StudioBook {
  id: string;
  title: string;
  image: string;
  publishedDate: string;
  fileProvider: StudioBookFileProvider;
  link: string;
  fileStoragePath: string;
  authorOrEditor: string;
  edition: string;
  category: string;
  pageCount: number;
  fileSizeMb: number;
  description: string;
  createdAt: string;
  updatedAt: string;
}
export interface StudioBookList { items: StudioBook[]; total: number }
export interface StudioBookInput {
  title: string;
  image?: string;
  imgbbDeleteUrl?: string;
  imageMeta?: StudioImageMeta | null;
  publishedDate?: string | null;
  fileProvider?: StudioBookFileProvider;
  link?: string;
  fileStoragePath?: string;
  authorOrEditor?: string;
  edition?: string;
  category?: string;
  pageCount?: number;
  fileSizeMb?: number;
  description?: string;
}
export type StudioBookUpdate = Partial<StudioBookInput>;

export type StudioMusicStatus = 'Pending' | 'Published' | 'Rejected';
export type StudioMusicFileProvider = 'url' | 'supabase-storage';
export interface StudioMusicTrack {
  id: string;
  title: string;
  bnTitle: string;
  artist: string;
  bnArtist: string;
  album: string;
  bnAlbum: string;
  genre: string;
  description: string;
  lyrics: string;
  videoLink: string;
  thumbnailUrl: string;
  thumbnailMeta: StudioImageMeta;
  artistImage: string;
  artistDescription: string;
  albumImage: string;
  albumDescription: string;
  audioUrl: string;
  fileProvider: StudioMusicFileProvider;
  fileStoragePath: string;
  fileSizeMb: number;
  durationSeconds: number;
  sortOrder: number;
  status: StudioMusicStatus;
  uploaderName: string;
  loveCount: number;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}
export interface StudioMusicList { items: StudioMusicTrack[]; total: number }
export interface StudioMusicOption {
  value: string;
  bnValue: string;
  image: string;
  description: string;
  isNew?: boolean;
}
export interface StudioMusicOptions {
  artists: StudioMusicOption[];
  albums: StudioMusicOption[];
  categories: StudioMusicOption[];
}
export interface StudioMusicInput {
  title: string;
  bnTitle?: string;
  artist?: string;
  bnArtist?: string;
  album?: string;
  bnAlbum?: string;
  genre?: string;
  description?: string;
  lyrics?: string;
  videoLink?: string;
  thumbnailUrl?: string;
  imgbbDeleteUrl?: string;
  thumbnailMeta?: StudioImageMeta | null;
  artistImage?: string;
  artistDescription?: string;
  albumImage?: string;
  albumDescription?: string;
  audioUrl?: string;
  fileProvider?: StudioMusicFileProvider;
  fileStoragePath?: string;
  fileSizeMb?: number;
  durationSeconds?: number;
  sortOrder?: number;
  status?: StudioMusicStatus;
}
export type StudioMusicUpdate = Partial<StudioMusicInput>;

export type StudioForumDiscussionStatus = 'Draft' | 'Publish' | 'Unpublish';
export type StudioForumReplyStatus = 'Publish' | 'Unpublish' | 'Removed';

export interface StudioForumCategory {
  id: string;
  slug: string;
  title: string;
  description: string;
  position: number;
  locked: boolean;
  createdAt: string;
}
export interface StudioForumCategorySummary extends StudioForumCategory {
  discussionCount: number;
}
export interface StudioForumCategoryInput {
  title: string;
  slug?: string;
  description?: string;
  position?: number;
  locked?: boolean;
}
export type StudioForumCategoryUpdate = Partial<StudioForumCategoryInput>;

export interface StudioForumDiscussionSummary {
  id: string;
  categoryId: string;
  categoryTitle: string;
  title: string;
  excerpt: string;
  authorName: string;
  status: StudioForumDiscussionStatus;
  official: boolean;
  coverImageUrl: string;
  viewsCount: number;
  repliesCount: number;
  createdAt: string;
  updatedAt: string;
  lastReplyAt: string;
}
export interface StudioForumDiscussion extends StudioForumDiscussionSummary {
  body: string;
  coverDeleteUrl: string;
}
export interface StudioForumDiscussionInput {
  categoryId: string;
  title: string;
  body: string;
  authorName?: string;
  status?: StudioForumDiscussionStatus;
  official?: boolean;
  coverImageUrl?: string;
  coverDeleteUrl?: string;
}
export type StudioForumDiscussionUpdate = Partial<StudioForumDiscussionInput>;

export interface StudioForumReplySummary {
  id: string;
  discussionId: string;
  discussionTitle: string;
  parentId: string;
  authorName: string;
  status: StudioForumReplyStatus;
  official: boolean;
  excerpt: string;
  likeCount: number;
  dislikeCount: number;
  agreeCount: number;
  createdAt: string;
  editedAt: string;
}
export interface StudioForumReply extends StudioForumReplySummary {
  body: string;
}
export interface StudioForumReplyInput {
  discussionId: string;
  parentId?: string;
  body: string;
  authorName?: string;
  status?: StudioForumReplyStatus;
  official?: boolean;
}
export type StudioForumReplyUpdate = Partial<Omit<StudioForumReplyInput, 'discussionId' | 'parentId'>>;

export interface StudioForumPayload {
  categories: StudioForumCategorySummary[];
  discussions: StudioForumDiscussionSummary[];
  replies: StudioForumReplySummary[];
  totals: {
    categories: number;
    discussions: number;
    publishedDiscussions: number;
    pendingDiscussions: number;
    hiddenDiscussions: number;
    replies: number;
    visibleReplies: number;
    reactions: number;
  };
}

export interface StudioWriter {
  id: string;
  name: string;
  image: string;
  designation: string;
  description: string;
  verified: boolean;
  location: string;
  createdAt: string;
  updatedAt: string;
}
export interface StudioWriterList { items: StudioWriter[]; total: number }
export interface StudioWriterInput {
  title?: string;
  image?: string;
  designation?: string;
  description?: string;
  location?: string;
  isVerified?: boolean;
}

export type StudioTranslationLanguage = 'bpy' | 'bn' | 'en';
export interface StudioTranslationFile {
  lang: StudioTranslationLanguage;
  label: string;
  rowCount: number;
  updatedAt: string;
}
export interface StudioTranslationRow {
  key: string;
  bpy: string;
  bn: string;
  en: string;
}
export interface StudioTranslationPayload {
  files: StudioTranslationFile[];
  rows: StudioTranslationRow[];
  total: number;
  editable: ['bpy'];
  readOnly: ['bn', 'en'];
}
export interface StudioTranslationExport {
  csv: string;
  filename: string;
  generatedAt: string;
}
export interface StudioTranslationWriteResult {
  ok: true;
  changed: boolean;
  rowCount: number;
  updatedAt: string;
}
export interface StudioTranslationInputRow {
  key: string;
  bpy?: string;
  bn?: string;
  en?: string;
}

export interface ImgbbUploadResult {
  url: string;
  display_url: string;
  delete_url: string;
  filename: string;
  size: number;
  mime: string;
  provider: 'imgbb';
  uploaded_at: string;
  image_meta: StudioImageMeta;
}

export interface StudioArticleUpdate {
  title?: string;
  subtitle?: string | null;
  image?: string | null;
  imgbbDeleteUrl?: string | null;
  imageMeta?: StudioImageMeta | null;
  inlineMedia?: StudioInlineMedia[] | null;
  content?: string;
  category?: string | null;
  categorySlug?: string | null;
  categoryId?: string | null;
  author?: string | null;
  authorImage?: string | null;
  authorId?: string | null;
  tags?: string[];
  slug?: string | null;
  publishedDate?: string | null;
  seoDescription?: string | null;
  status?: string;
  featured?: boolean;
  slider?: boolean;
  special?: boolean;
}

export interface StudioUserArticleUpdate {
  title?: string;
  contentTitle?: string | null;
  thumbnail?: string | null;
  imgbbDeleteUrl?: string | null;
  thumbnailMeta?: StudioImageMeta | null;
  inlineMedia?: StudioInlineMedia[] | null;
  content?: string;
  categoryId?: string | null;
  writerName?: string;
  writerDesignation?: string;
  writerProfileImage?: string | null;
  writerProfileDeleteUrl?: string | null;
  writerProfileMeta?: StudioImageMeta | null;
  writerEmail?: string;
  writerFacebook?: string;
  designation?: string;
  address?: string;
  phone?: string;
  tags?: string[];
  slug?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  status?: string;
  featured?: boolean;
  slider?: boolean;
  special?: boolean;
}

export interface CategorySummary { name: string; slug: string; thumbnail: string }
export interface CategoryCount extends CategorySummary { count: number }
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

export interface ArticleList {
  items: Article[];
  total: number;
  page: number;
  pages: number;
  category?: CategorySummary | null;
}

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
