export interface Pagination {
    total: number
    page: number
    limit: number
    total_pages: number
    has_next: boolean
    has_previous: boolean
    next_cursor?: string | null
    total_relation?: string
}

export interface ApiResponse<T> {
    success: boolean
    message?: string
    data: T
}

export interface Entity {
    name: string
    slug: string
}

export interface MangaContent {
    genres?: Entity[]
    content_rating?: string | null
    is_adult?: boolean | null
}

export interface MangaItem extends MangaContent {
    id: string
    url: string
    slug: string
    name: string
    cover: string
    status?: string
    rating?: number | null
    views?: number | null
    stats?: { views?: number }
    updated_at?: string | null
    latest_chapters?: ChapterItem[]
}

export interface ChapterItem {
    id: string
    url: string
    slug: string
    name: string
    updated_at: string
    number: number | null
}

export interface MangaDetails extends MangaItem {
    summary: string
    alt_names?: { name: string }[]
    authors?: Entity[]
    artists?: Entity[]
    tags?: Entity[]
    formats?: Entity[]
    type?: Entity | null
}

export type HomeResponse = ApiResponse<{
    hero: MangaItem[]
    trending: MangaItem[]
    popular: MangaItem[]
    latest: { items: MangaItem[], pagination: Pagination }
}>

export type MangaResponse = ApiResponse<{ title: MangaDetails }>

export type ChapterResponse = ApiResponse<{
    chapter: ChapterItem & { images: string[] }
}>

export type ChaptersResponse = ApiResponse<{ chapters: ChapterItem[] }>

export type GenresResponse = ApiResponse<{ items: Entity[] }>

export type SearchResponse = ApiResponse<{
    items: MangaItem[]
    pagination: Pagination
}>
