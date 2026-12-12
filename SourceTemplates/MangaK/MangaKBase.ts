import {
    Chapter,
    ChapterDetails,
    ChapterProviding,
    HomePageSectionsProviding,
    HomeSection,
    MangaProviding,
    PagedResults,
    Tag,
    SearchRequest,
    SearchResultsProviding,
    SourceManga,
    TagSection,
    SearchField,
    RequestManager,
    HomeSectionType,
    PartialSourceManga,
    DUISection
} from '@paperback/types'
import type {
    HomeResponse,
    ApiResponse,
    MangaContent,
    MangaDetails,
    Pagination as PaginationMetadata,
    GenresResponse,
    SearchResponse,
    MangaResponse,
    ChapterResponse,
    ChaptersResponse
} from '@template/MangaK/interfaces'
import { URLBuilder } from '../../src/UrlBuilder'
import Fuse from 'fuse.js/basic'
import { resolveChapterNumbers } from './ChapterUtils'

// Convert 1997-12-31T00:00:00.000Z to "Dec 31, 1997" or "Today" or "Yesterday" or "3 days ago"
const toShortDisplayDate = (dateString?: string | null): string | undefined => {
    if (!dateString) return undefined

    const date = new Date(dateString)

    if (isNaN(date.getTime())) return undefined

    const now = new Date()
    const diffInMs = now.getTime() - date.getTime()
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60))
    const diffInDays = Math.floor(diffInMinutes / (60 * 24))

    if (diffInMinutes < 1) {
        return 'Just now'
    } else if (diffInMinutes < 60) {
        return `${diffInMinutes} minutes ago`
    } else if (diffInMinutes < 60 * 24) {
        const hours = Math.floor(diffInMinutes / 60)
        return `${hours} hour${hours > 1 ? 's' : ''} ago`
    }
    else if (diffInDays === 0) {
        return 'Today'
    } else if (diffInDays === 1) {
        return 'Yesterday'
    } else if (diffInDays < 7) {
        return `${diffInDays} days ago`
    } else {
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    }
}

const TAG_SECTIONS = [
    // <option value="newest">Recently Added</option><option value="popular">Most Followed</option><option value="rating">Highest Rating</option><option value="views_today">Most Viewed: Today</option><option value="views_7days">Most Viewed: 7 Days</option><option value="views_30days">Most Viewed: 30 Days</option><option value="views">Most Viewed: All Time</option><option value="chapters">Most Chapters</option><option value="alphabetical">A-Z</option>
    {
        id: 'sortBy',
        label: 'Sort By',
        tags: [
            // { // This one is the default
            //     id: 'best_match',
            //     label: 'Best Match'
            // }
            {
                id: 'latest',
                label: 'Latest'
            },
            {
                id: 'newest',
                label: 'Newest'
            },
            {
                id: 'popular',
                label: 'Most Followed'
            },
            {
                id: 'rating',
                label: 'Highest Rating'
            },
            {
                id: 'views_today',
                label: 'Most Viewed: Today'
            },
            {
                id: 'views_7days',
                label: 'Most Viewed: 7 Days'
            },
            {
                id: 'views_30days',
                label: 'Most Viewed: 30 Days'
            },
            {
                id: 'views',
                label: 'Most Viewed: All Time'
            },
            {
                id: 'chapters',
                label: 'Most Chapters'
            },
            {
                id: 'alphabetical',
                label: 'A-Z'
            }
        ]
    },
    // <option value="">Any</option><option value="safe">Safe</option><option value="suggestive">Suggestive</option><option value="erotica">Erotica</option><option value="pornographic">Pornographic</option>
    {
        id: 'contentRating',
        label: 'Content Rating',
        tags: [
            {
                id: 'safe',
                label: 'Safe'
            },
            {
                id: 'suggestive',
                label: 'Suggestive'
            },
            {
                id: 'erotica',
                label: 'Erotica'
            },
            {
                id: 'pornographic',
                label: 'Pornographic'
            }
        ]
    },
    // <option value="">Any</option><option value="manga">Manga</option><option value="manhwa">Manhwa</option><option value="manhua">Manhua</option>
    {
        id: 'type',
        label: 'Type',
        tags: [
            {
                id: 'manga',
                label: 'Manga'
            },
            {
                id: 'manhwa',
                label: 'Manhwa'
            },
            {
                id: 'manhua',
                label: 'Manhua'
            }
        ]
    },
    // <option value="">Any</option><option value="__group_boy__">Boy (Shounen + Seinen)</option><option value="__group_girl__">Girl (Shoujo + Josei)</option><option value="shounen">Shounen</option><option value="shoujo">Shoujo</option><option value="seinen">Seinen</option><option value="josei">Josei</option>
    {
        id: 'demographic',
        label: 'Demographic',
        tags: [
            {
                id: 'shounen',
                label: 'Shounen (Boy)'
            },
            {
                id: 'shoujo',
                label: 'Shoujo (Boy)'
            },
            {
                id: 'seinen',
                label: 'Seinen (Girl)'
            },
            {
                id: 'josei',
                label: 'Josei (Girl)'
            }
        ]
    },
    // <option value="">Any</option><option value="ongoing">Ongoing</option><option value="completed">Completed</option><option value="hiatus">Hiatus</option><option value="cancelled">Cancelled</option>
    {
        id: 'status',
        label: 'Status',
        tags: [
            {
                id: 'ongoing',
                label: 'Ongoing'
            },
            {
                id: 'completed',
                label: 'Completed'
            },
            {
                id: 'hiatus',
                label: 'Hiatus'
            },
            {
                id: 'cancelled',
                label: 'Cancelled'
            }
        ]
    }
] as const
const SEARCH_FIELDS = [
    {
        id: 'min_ch',
        name: 'Minimum Chapter Count',
        placeholder: 'e.g. 50'
    },
    {
        id: 'author',
        name: 'Authors',
        placeholder: 'e.g. RomanticKat NIGYEONG'
    }
]

const CONTENT_RATINGS = ['safe', 'suggestive', 'erotica', 'pornographic'] as const
const BLOCKED_GENRES = ['adult', 'mature', 'hentai', 'smut', 'yaoi', 'yuri']

export abstract class MangaKBase
    implements
        MangaProviding,
        ChapterProviding,
        SearchResultsProviding,
        HomePageSectionsProviding
{
    abstract baseUrl: string
    abstract apiUrl: string

    stateManager = App.createSourceStateManager()

    async getSourceMenu(): Promise<DUISection> {
        return App.createDUISection({
            id: 'settings',
            header: 'Source Settings',
            isHidden: false,
            rows: async () => [
                App.createDUINavigationButton({
                    id: 'contentSettingsNavBtn',
                    label: 'Content Settings',
                    form: App.createDUIForm({
                        onSubmit: async () => {},
                        sections: async () => [
                            App.createDUISection({
                                id: 'contentSettingsSection',
                                isHidden: false,
                                footer: 'Includes the selected content rating and all lower ratings.',
                                rows: async () => [
                                    App.createDUISelect({
                                        id: 'maximumContentRating',
                                        label: 'Maximum Content Rating',
                                        options: [...CONTENT_RATINGS],
                                        allowsMultiselect: false,
                                        labelResolver: async (rating) =>
                                            rating.charAt(0).toUpperCase() + rating.slice(1),
                                        value: App.createDUIBinding({
                                            get: async () => [CONTENT_RATINGS[await this.maximumContentRating()]],
                                            set: async (value: string[]) => {
                                                const rating = value[0]
                                                if (!CONTENT_RATINGS.some((option) => option === rating)) {
                                                    // Invalid content rating
                                                    return
                                                }
                                                await this.stateManager.store('maximumContentRating', rating)
                                            }
                                        })
                                    })
                                ]
                            }),
                            App.createDUISection({
                                id: 'genreContentRatingSettingsSection',
                                isHidden: false,
                                footer: 'Content ratings are not always set. When a manga has no content rating, filter it by its Adult and Mature genres instead. Untagged NSFW content may still appear.',
                                rows: async () => [
                                    App.createDUISwitch({
                                        id: 'filterGenreContentRatingSwitch',
                                        label: 'Genre Content Rating Filtering',
                                        value: App.createDUIBinding({
                                            get: async () => await this.genreContentRatingFiltering(),
                                            set: async (value: boolean) => {
                                                await this.stateManager.store('filterGenreContentRating', value)
                                            }
                                        })
                                    })
                                ]
                            })
                        ]
                    })
                })
            ]
        })
    }

    private async genreContentRatingFiltering(): Promise<boolean> {
        return (await this.stateManager.retrieve('filterGenreContentRating')) === true
    }

    private async maximumContentRating(): Promise<number> {
        const rating = await this.stateManager.retrieve('maximumContentRating')
        const index = CONTENT_RATINGS.findIndex((option) => option === rating)
        return index < 0 ? CONTENT_RATINGS.length - 1 : index
    }

    private isAllowed(manga: MangaContent, maximum: number, filterGenres: boolean): boolean {
        const rating = manga.content_rating
        if (rating != null) {
            const index = CONTENT_RATINGS.findIndex((option) => option === rating.toLowerCase())
            // Unrecognized ratings are treated as the most restrictive.
            return (index < 0 ? CONTENT_RATINGS.length - 1 : index) <= maximum
        }
        // Undetermined rating: the adult flag imposes an erotica floor.
        if (manga.is_adult === true && maximum < 2) return false
        if (filterGenres && manga.genres?.some((genre) =>
            BLOCKED_GENRES.includes(genre.name.trim().toLowerCase()) ||
            BLOCKED_GENRES.includes(genre.slug.trim().toLowerCase())
        )) {
            return false
        }
        return true
    }

    private async filterContent<T extends MangaContent & { slug: string }>(
        items: T[]
    ): Promise<T[]> {
        const maximum = await this.maximumContentRating()
        const filterGenres = await this.genreContentRatingFiltering()
        if (maximum >= CONTENT_RATINGS.length - 1 && !filterGenres) return items

        const needsDetails = (item: T): boolean =>
            item.content_rating === undefined ||
            (item.content_rating === null && filterGenres && !item.genres)
        const allowed = await Promise.all(items.map(async (item) => {
            // Some listings omit the content rating or genres; validate against the details.
            const manga: MangaContent = needsDetails(item)
                ? await this.fetchManga(item.slug)
                : item
            return this.isAllowed(manga, maximum, filterGenres)
        }))
        return items.filter((_, index) => allowed[index])
    }

    sections = {
        hero: {
            extractor: (
                data: HomeResponse['data']
            ): PartialSourceManga[] => {
                return data.hero.map((item) =>
                    App.createPartialSourceManga({
                        mangaId: item.slug,
                        title: item.name,
                        image: item.cover
                    })
                )
            },
            section: App.createHomeSection({
                id: 'hero',
                type: HomeSectionType.featured,
                title: 'Hot This Week',
                containsMoreItems: false
            }),
            viewMore: undefined
        },
        trending: {
            extractor: (
                data: HomeResponse['data']
            ): PartialSourceManga[] => {
                return data.trending.map((item) =>
                    App.createPartialSourceManga({
                        mangaId: item.slug,
                        title: item.name,
                        image: item.cover,
                        subtitle: [
                            item.rating != null ? `\u2b50 ${item.rating}` : undefined,
                            (item.views ?? item.stats?.views) != null
                                ? `\ud83d\udd25 ${item.views ?? item.stats?.views}`
                                : undefined
                        ].filter(Boolean).join(' ') || undefined
                    })
                )
            },
            section: App.createHomeSection({
                id: 'trending',
                type: HomeSectionType.singleRowNormal,
                title: 'Trending Today',
                containsMoreItems: true
            }),
            viewMore: {
                sort: 'views_today'
            }
        },
        popular: {
            extractor: (
                data: HomeResponse['data']
            ): PartialSourceManga[] => {
                return data.popular.map((item) =>
                    App.createPartialSourceManga({
                        mangaId: item.slug,
                        title: item.name,
                        image: item.cover,
                        subtitle: toShortDisplayDate(item.updated_at) ?? undefined
                    })
                )
            },
            section: App.createHomeSection({
                id: 'popular',
                type: HomeSectionType.singleRowNormal,
                title: 'Popular Updates',
                containsMoreItems: false
            }),
            viewMore: {
                sort: 'popular'
            }
        },
        latest: {
            extractor: (
                data: HomeResponse['data']
            ): PartialSourceManga[] => {
                return data.latest.items.map((item) =>
                    App.createPartialSourceManga({
                        mangaId: item.slug,
                        title: item.name,
                        image: item.cover,
                        subtitle: item.latest_chapters?.[0]
                            ? item.latest_chapters[0].name
                            : (toShortDisplayDate(item.updated_at) ?? item.status)
                    })
                )
            },
            section: App.createHomeSection({
                id: 'latest',
                type: HomeSectionType.singleRowNormal,
                title: 'Recently Updated',
                containsMoreItems: true
            }),
            viewMore: {
                sort: 'latest'
            }
        }
    } as const
    SEARCH_FIELDS: SearchField[] = SEARCH_FIELDS.map(App.createSearchField)
    TAG_SECTIONS: TagSection[] = TAG_SECTIONS.map((section) =>
        App.createTagSection({
            id: section.id,
            label: section.label,
            tags: section.tags.map(App.createTag)
        })
    )

    requestManager: RequestManager = App.createRequestManager({
        requestsPerSecond: 150,
        requestTimeout: 15000,
        interceptor: {
            interceptRequest: async (request) => {
                request.headers = {
                    ...request.headers,
                    origin: this.baseUrl,
                    referer: `${this.baseUrl}/`
                }
                return request
            },
            interceptResponse: async (response) => {
                if (response.status >= 400) {
                    let message: string | undefined
                    try {
                        message = JSON.parse(response.data ?? '{}').message
                    } catch {
                        // Error responses may contain an HTML challenge rather than JSON.
                    }
                    throw new Error(message || `Request failed with status ${response.status}`)
                }
                return response
            }
        }
    })

    private async fetchApi<T>(route: string): Promise<T> {
        const response = await this.requestManager.schedule(
            App.createRequest({
                url: `${this.apiUrl}/${route}`,
                method: 'GET'
            }),
            1
        )

        let data: ApiResponse<T>
        try {
            data = JSON.parse(response.data ?? '') as ApiResponse<T>
        } catch {
            throw new Error('The API returned an invalid JSON response')
        }
        if (data?.success === false || data?.data == null) {
            throw new Error(data?.message || 'The API returned no data')
        }
        return data.data
    }

    private async fetchManga(mangaId: string): Promise<MangaDetails> {
        const data = await this.fetchApi<MangaResponse['data']>(
            `titles/by-slug/${encodeURIComponent(mangaId)}?include=details`
        )
        return data.title
    }

    getMangaShareUrl(mangaId: string): string {
        return `${this.baseUrl}/${mangaId}`
    }
    async getHomePageSections(
        sectionCallback: (section: HomeSection) => void
    ): Promise<void> {
        Object.values(this.sections).forEach((sectionObj) => {
            sectionCallback(sectionObj.section)
        })
        const data = await this.fetchApi<HomeResponse['data']>('titles/home')
        const [hero, trending, popular, latest] = await Promise.all([
            this.filterContent(data.hero),
            this.filterContent(data.trending),
            this.filterContent(data.popular),
            this.filterContent(data.latest.items)
        ])
        data.hero = hero
        data.trending = trending
        data.popular = popular
        data.latest.items = latest
        Object.values(this.sections).forEach((sectionObj) => {
            sectionObj.section.items = sectionObj.extractor(data)
            sectionCallback(sectionObj.section)
        })
    }
    async getViewMoreItems(
        homepageSectionId: string,
        metadata?: PaginationMetadata
    ): Promise<PagedResults> {
        const sectionObj = Object.values(this.sections).find(
            (section) => section.section.id === homepageSectionId
        )
        if (!sectionObj?.viewMore || !('sort' in sectionObj.viewMore)) {
            throw new Error('Invalid homepage section ID')
        }

        const page = metadata?.page ?? 1
        const urlBuilder = new URLBuilder('titles')
            .addPathComponent('search')
            .addQueryParameter('page', page.toString())
            .addQueryParameter('limit', '24')
            .addQueryParameter('sort', sectionObj.viewMore.sort)

        const data = await this.fetchApi<SearchResponse['data']>(
            urlBuilder.build()
        )

        const pagination = data.pagination
        const results = (await this.filterContent(data.items)).map((item) =>
            App.createPartialSourceManga({
                mangaId: item.slug,
                title: item.name,
                image: item.cover,
                subtitle: item.latest_chapters?.[0]
                    ? `Ch. ${item.latest_chapters[0].number}`
                    : item.status
            })
        )

        return App.createPagedResults({
            results,
            metadata: pagination.has_next
                ? { ...pagination, page: pagination.page + 1 }
                : undefined
        })
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const manga = await this.fetchManga(mangaId)

        const titles = [manga.name]
        if (manga.alt_names) {
            for (const altName of manga.alt_names) {
                if (!titles.includes(altName.name)) {
                    titles.push(altName.name)
                }
            }
        }

        const tagSections: TagSection[] = []

        if (manga.genres?.length) {
            tagSections.push(
                App.createTagSection({
                    id: 'genres',
                    label: 'Genres',
                    tags: manga.genres.map((genre) =>
                        App.createTag({
                            id: genre.slug,
                            label: genre.name
                        })
                    )
                })
            )
        }

        if (manga.tags?.length) {
            tagSections.push(
                App.createTagSection({
                    id: 'tags',
                    label: 'Tags',
                    tags: manga.tags.map((tag) =>
                        App.createTag({
                            id: tag.slug,
                            label: tag.name
                        })
                    )
                })
            )
        }

        if (manga.formats?.length) {
            tagSections.push(
                App.createTagSection({
                    id: 'formats',
                    label: 'Formats',
                    tags: manga.formats.map((format) =>
                        App.createTag({
                            id: format.slug,
                            label: format.name
                        })
                    )
                })
            )
        }

        if (manga.type) {
            tagSections.push(
                App.createTagSection({
                    id: 'type',
                    label: 'Type',
                    tags: [
                        App.createTag({
                            id: manga.type.slug,
                            label: manga.type.name
                        })
                    ]
                })
            )
        }

        if (manga.content_rating) {
            tagSections.push(
                App.createTagSection({
                    id: 'contentRating',
                    label: 'Content Rating',
                    tags: [
                        App.createTag({
                            id: manga.content_rating,
                            label:
                                manga.content_rating.charAt(0).toUpperCase() +
                                manga.content_rating.slice(1)
                        })
                    ]
                })
            )
        }

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles,
                image: manga.cover,
                author:
                    manga.authors?.length
                        ? manga.authors.map((author) => author.name).join(', ')
                        : 'Unknown',
                artist:
                    manga.artists?.length
                        ? manga.artists.map((artist) => artist.name).join(', ')
                        : 'Unknown',
                desc: manga.summary,
                status: manga.status?.toLowerCase() ?? 'unknown',
                tags: tagSections,
                covers: [manga.cover]
            })
        })
    }
    async getChapters(mangaId: string): Promise<Chapter[]> {
        // Resolve persisted slugs to API IDs without exposing those IDs to Paperback.
        const manga = await this.fetchManga(mangaId)
        const data = await this.fetchApi<ChaptersResponse['data']>(
            `titles/${encodeURIComponent(manga.id)}/chapters`
        )
        return resolveChapterNumbers(data.chapters).map(({ chapter, chapNum }) =>
            App.createChapter({
                id: chapter.slug,
                name: chapter.name,
                chapNum,
                time: new Date(chapter.updated_at),
                langCode: '🇬🇧'
            })
        )
    }
    async getChapterDetails(
        mangaId: string,
        chapterId: string
    ): Promise<ChapterDetails> {
        const data = await this.fetchApi<ChapterResponse['data']>(
            `titles/by-slug/${encodeURIComponent(mangaId)}/chapters/${encodeURIComponent(chapterId)}?include=details`
        )
        const chapter = data.chapter

        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages: chapter.images
        })
    }
    async getSearchResults(
        query: SearchRequest,
        metadata?: PaginationMetadata
    ): Promise<PagedResults> {
        const page = metadata?.page ?? 1
        const urlBuilder = new URLBuilder('titles')
            .addPathComponent('search')
            .addQueryParameter('page', page.toString())
            .addQueryParameter('limit', '24')

        const tagSectionsById = this.TAG_SECTIONS.reduce(
            (sections, section) => {
                sections[section.id] = new Set(
                    section.tags.map((tag) => tag.id)
                )
                return sections
            },
            {} as Record<string, Set<string>>
        )
        const knownStaticTagIds = new Set(
            Object.values(tagSectionsById).flatMap((tagIds) => [...tagIds])
        )

        const getTagIdsForSection = (
            tags: Tag[],
            sectionId: string
        ): string[] => {
            const sectionTagIds = tagSectionsById[sectionId]
            if (!sectionTagIds) {
                return []
            }

            return tags
                .map((tag) => tag.id)
                .filter((tagId) => sectionTagIds.has(tagId))
        }
        // TODO: Fix this if there will be more dynamically fetched tag sections in the future.
        const getGenreTagIds = (tags: Tag[]): string[] => {
            return tags
                .map((tag) => tag.id)
                .filter((tagId) => !knownStaticTagIds.has(tagId))
        }

        const sortBy = getTagIdsForSection(query.includedTags, 'sortBy')[0]
        if (sortBy) {
            urlBuilder.addQueryParameter('sort', sortBy)
        }

        const contentRating = getTagIdsForSection(
            query.includedTags,
            'contentRating'
        )[0]
        if (contentRating) {
            urlBuilder.addQueryParameter('content_rating', contentRating)
        }

        const types = getTagIdsForSection(query.includedTags, 'type')
        if (types.length > 0) {
            urlBuilder.addQueryParameter('type', types.join(','))
        }

        const demographics = getTagIdsForSection(
            query.includedTags,
            'demographic'
        )
        if (demographics.length > 0) {
            urlBuilder.addQueryParameter('demographic', demographics.join(','))
        }

        const statuses = getTagIdsForSection(query.includedTags, 'status')
        if (statuses.length > 0) {
            urlBuilder.addQueryParameter('status', statuses.join(','))
        }

        const includedGenres = getGenreTagIds(query.includedTags)
        if (includedGenres.length > 0) {
            urlBuilder.addQueryParameter('genres', includedGenres.join(','))
        }

        const excludedGenres = getGenreTagIds(query.excludedTags)
        if (excludedGenres.length > 0) {
            urlBuilder.addQueryParameter('exclude', excludedGenres.join(','))
        }

        const minChapterCount = query.parameters.min_ch
        if (minChapterCount !== undefined && minChapterCount !== '') {
            const parsedMinChapterCount = Number(minChapterCount)
            if (Number.isNaN(parsedMinChapterCount)) {
                throw new Error(
                    'Invalid input for Minimum Chapter Count. Please enter a valid number.'
                )
            }

            urlBuilder.addQueryParameter(
                'min_ch',
                parsedMinChapterCount.toString()
            )
        }

        const author = query.parameters.author?.toString().trim()
        if (author) {
            urlBuilder.addQueryParameter('author', encodeURIComponent(author))
        }

        // Explicitly reduce to 200 characters to prevent serverside error constraint of max 200 character query (but it really is 52 characters???)
        const title = query.title?.trim()
        if (title) {
            urlBuilder.addQueryParameter(
                'q',
                encodeURIComponent(title.slice(0, 50))
            )
        }

        const data = await this.fetchApi<SearchResponse['data']>(
            urlBuilder.build()
        )

        const pagination = data.pagination

        // Because the native search endpoint does not match nicely
        // Therefore we do a second search pass using a local fuzzy search
        const unsortedResults = (await this.filterContent(data.items)).map((item) => ({
            mangaId: item.slug,
            title: item.name,
            image: item.cover,
            subtitle: item.latest_chapters?.[0]
                ? `Ch. ${item.latest_chapters[0].number}`
                : item.status
        }))
        const fuse = new Fuse(unsortedResults, {
            keys: ['title'],
            includeScore: true
        })
        const results = (title
            ? fuse.search(title).map((result) => result.item)
            : unsortedResults
        ).map((item) => App.createPartialSourceManga(item))

        return App.createPagedResults({
            results,
            metadata: pagination.has_next
                ? {
                      ...pagination,
                      page: pagination.page + 1
                  }
                : undefined
        })
    }
    async getSearchTags?(): Promise<TagSection[]> {
        const tagSections: TagSection[] = [...this.TAG_SECTIONS]
        /// Genres
        const genresData = await this.fetchApi<GenresResponse['data']>('genres')
        const genreTags: Tag[] = []
        genresData.items.forEach((genre) => {
            // check if tag is already present in tagSections, skip it
            if (
                tagSections.some((section) =>
                    section.tags.some((tag) => tag.id === genre.slug)
                )
            ) {
                return
            }
            genreTags.push(
                App.createTag({
                    id: genre.slug,
                    label: genre.name
                })
            )
        })
        tagSections.push(
            App.createTagSection({
                id: 'genres',
                label: 'Genres',
                tags: genreTags
            })
        )
        ///
        return tagSections
    }
    async getSearchFields?(): Promise<SearchField[]> {
        return this.SEARCH_FIELDS
    }
    async supportsTagExclusion?(): Promise<boolean> {
        return true
    }
    async supportsSearchOperators?(): Promise<boolean> {
        return false
    }
}
