'use client'
import { FaPlay, FaEllipsisV } from "react-icons/fa";
import Image from "next/image";
import { isImageKitUrl } from "../../utils/imageKit";
import { useEffect, useState } from "react";
import { Mic, X } from "lucide-react";
import { HiOutlineDotsCircleHorizontal } from "react-icons/hi";
import { IoIosSearch } from "react-icons/io";
import { MdOutlinePlaylistAdd } from "react-icons/md";
import { PiDownloadSimpleDuotone } from "react-icons/pi";
import { useRouter } from "next/navigation";
import slugify from "slugify";
import { handleDefaultSearchApi, handleSearchApi } from "../../app/api/search";
import NotFoundPage from "../dashboard/NotFound";
import { showSuccess } from "../../utils/toastService";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

// Total listening time in seconds: the book's own total if the API sends it, otherwise the
// sum of its episodes' durations; 0 when the API sends neither.
const totalSeconds = (item: any): number => {
    const bookTotal = Number(item?.total_duration ?? item?.book_details?.total_duration);
    if (bookTotal > 0) {
        return bookTotal;
    }
    const episodes = Array.isArray(item?.podcast_episode_details) ? item.podcast_episode_details : [];
    return episodes.reduce((sum: number, episode: any) => sum + (Number(episode?.duration) || 0), 0);
};

// "13 mins" / "1 hr 5 mins", the same style as the book page; empty when there is no duration.
const listingDuration = (item: any): string => {
    const seconds = totalSeconds(item);
    if (seconds <= 0) {
        return "";
    }
    const minutes = Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE));
    if (minutes < MINUTES_PER_HOUR) {
        return `${minutes} mins`;
    }
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    const rest = minutes % MINUTES_PER_HOUR;
    return rest ? `${hours} hr ${rest} mins` : `${hours} hr`;
};

export default function SearchClient() {
    const router = useRouter();
    const [notFound, setNotFound] = useState(false);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [listening, setListening] = useState(false);
    const [defaultSearchData, setDefaultSearchData] = useState({
        rankingSearch: [],
        popularSearch: []
    });

    const fetchData = async () => {
        try {
            const country = localStorage.getItem('country') || "";
            setLoading(true);
            const result = await handleDefaultSearchApi(country);
            setDefaultSearchData({
                rankingSearch: result.response.result.result_ranking.podcasts_bucket.contents,
                popularSearch: result.response.result.result_popular.podcasts_bucket.contents
            });
            setLoading(false);
        } catch (error) {
            console.log("Failed to fetch podcast:", error);
            setLoading(false);
        }
    };

    const clearSearch = () => {
        setSearch("");
        fetchData();
    };

    const handleSearch = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        if (!value) {
            clearSearch();
            return;
        }
        setSearch(value);
        const country = localStorage.getItem('country') || "";
        const result = await handleSearchApi(value, country);
        setDefaultSearchData({
            rankingSearch: [],
            popularSearch: result?.response?.result?.podcasts_bucket?.contents
        });
    };

    const handleDetail = (conId: number, conName: string) => {
        router.push(`/home/podcast/${encodeURIComponent(conId)}/${slugify(conName, { lower: true })}`);
    };

    const handleSeeAll1 = () => {
        localStorage.setItem('seeAllData', JSON.stringify(defaultSearchData?.rankingSearch));
        router.push(`/home/see-all/${slugify("Ranking Podcast", { lower: true })}`);
    };

    const handleSeeAll2 = () => {
        localStorage.setItem('seeAllData', JSON.stringify(defaultSearchData?.popularSearch));
        router.push(`/home/see-all/${slugify("Popular Podcast", { lower: true })}`);
    };

    const startListening = () => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

        if (!SpeechRecognition) {
            showSuccess('Speech recognition not supported in this browser.');
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => setListening(true);
        recognition.onend = () => setListening(false);

        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript;
            setSearch(transcript);
            handleSearch({ target: { value: transcript } } as React.ChangeEvent<HTMLInputElement>);
        };

        recognition.onerror = (event: any) => {
            console.log("Speech recognition error:", event.error);
            setListening(false);
        };

        recognition.start();
    };

    useEffect(() => {
        fetchData();
    }, []);

    const shimmerArray1 = Array(3).fill(0);
    const shimmerArray2 = Array(5).fill(0);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-6">
                    <Image height={24} width={24} alt="search" src="/images/Search.png" />
                    <h1 className="text-xl font-semibold">Search</h1>
                </div>
                {/* <div className="rounded-full cursor-pointer">
                    <HiOutlineDotsCircleHorizontal className="w-7 h-7" />
                </div> */}
            </div>

            <div
            style={{
                background: "radial-gradient(92.09% 394.93% at 7.91% 50%, #F3E8FF 0%, #FFE4E8 100%)", // lighter version of gradient
            }}
            className="rounded-2xl px-4 py-1 flex items-center"
            >
            <IoIosSearch className="h-8 w-8 text-gray-500 cursor-pointer mr-1" />

            <input
                type="text"
                value={search}
                onChange={handleSearch}
                placeholder="Search Shows, Books, Podcasts"
                className="w-full px-3 py-2 bg-transparent text-black outline-none placeholder-gray-500 placeholder:text-sm"
            />

            {search && (
                <X
                className="h-8 w-8 text-gray-500 cursor-pointer mx-2"
                style={{ color: "#6B0DFF" }} // mic always dark purple
                onClick={clearSearch}
                />
            )}

            <Mic
                className={`h-8 w-8 cursor-pointer ${listening ? 'animate-pulse' : ''}`}
                style={{ color: "#6B0DFF" }} // mic always dark purple
                onClick={startListening}
            />
            </div>


            {/* Listening card */}
            {listening && (
                <div className="fixed inset-0 backdrop-blur-sm bg-white/30 flex justify-center items-center z-50">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-[320px] text-center relative border border-purple-200">
                        <button
                            className="absolute top-3 right-3 text-gray-500 hover:text-gray-700"
                            onClick={() => setListening(false)}
                        >
                            <X className="h-5 w-5" />
                        </button>
                        <div className="flex flex-col items-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center animate-pulse">
                                <Mic className="h-8 w-8 text-purple-600" />
                            </div>
                            <p className="text-sm font-medium text-gray-700">
                                Listening... Speak now
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {notFound ? <NotFoundPage /> : (
                <>
                    <div>
                        {defaultSearchData?.rankingSearch?.length !== 0 && <div className="flex justify-between items-center mb-2">
                            <h2 className="text-md font-semibold">Popular & Trending Authors</h2>
                            {!loading && (
                                <button onClick={handleSeeAll1} className="text-sm text-purple-600 font-semibold cursor-pointer">
                                    See All
                                </button>
                            )}
                        </div>}

                        <div
                            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                            className="flex gap-4 overflow-x-auto pb-2"
                        >
                            {loading
                                ? shimmerArray1.map((_, idx) => (
                                    <div key={idx} className="w-[150px] h-[150px] bg-gray-300 animate-pulse rounded-lg" />
                                ))
                                : defaultSearchData?.rankingSearch?.map((author: any) => (
                                    <Image
                                        key={author.conId}
                                        src={author.imgIrl}
                                        unoptimized={isImageKitUrl(author.imgIrl)}
                                        width={150}
                                        height={150}
                                        alt="Author"
                                        className="rounded-lg object-cover cursor-pointer"
                                        onClick={() => handleDetail(author?.conId, author?.conName)}
                                    />
                                ))}
                        </div>
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <h2 className="text-md font-semibold">Most Listened Podcasts</h2>
                            {!loading && (
                                <button onClick={handleSeeAll2} className="text-sm text-purple-600 font-semibold cursor-pointer">
                                    See All
                                </button>
                            )}
                        </div>

                        <div className="space-y-4">
                            {loading
                                ? shimmerArray2.map((_, idx) => (
                                    <div key={idx} className="flex items-center gap-4 animate-pulse">
                                        <div className="w-[150px] h-[150px] bg-gray-300 rounded-md" />
                                        <div className="flex-1 space-y-2">
                                            <div className="h-4 w-3/4 bg-gray-300 rounded" />
                                            <div className="h-3 w-1/2 bg-gray-300 rounded" />
                                            <div className="h-3 w-1/4 bg-gray-300 rounded" />
                                            <div className="flex gap-4 mt-3">
                                                <div className="w-20 h-8 bg-gray-300 rounded" />
                                                <div className="w-6 h-6 bg-gray-300 rounded-full" />
                                                <div className="w-6 h-6 bg-gray-300 rounded-full" />
                                                <div className="w-6 h-6 bg-gray-300 rounded-full" />
                                            </div>
                                        </div>
                                    </div>
                                ))
                                : defaultSearchData?.popularSearch?.map((podcast: any) => (
                                    <div key={podcast.conId} className="flex items-center gap-4">
                                        <Image
                                            src={podcast.imgIrl}
                                            unoptimized={isImageKitUrl(podcast.imgIrl)}
                                            width={150}
                                            height={150}
                                            alt="Podcast"
                                            className="rounded-md object-cover cursor-pointer"
                                        />
                                        <div className="flex-1">
                                            <h3 className="text-sm font-semibold leading-snug">
                                                {podcast.conName}
                                            </h3>
                                            {podcast.author && (
                                                <p className="text-xs text-gray-500">{podcast.author}</p>
                                            )}
                                            {listingDuration(podcast) && (
                                                <div className="flex items-center text-xs text-gray-500 mt-1">
                                                    <span>{listingDuration(podcast)}</span>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-5 mt-2">
                                                <button
                                                    style={{ height: "32px", width: "79px", background: "radial-gradient(92.09% 394.93% at 7.91% 50%, #6B0DFF 0%, #FF6B79 100%)" }}
                                                    onClick={() => handleDetail(podcast?.conId, podcast?.conName)}
                                                    className="text-white py-1 px-4 rounded-md flex items-center justify-center text-xs gap-x-2 transition hover:opacity-90 cursor-pointer"
                                                >
                                                    <FaPlay size={12} />
                                                    Play
                                                </button>
                                                <MdOutlinePlaylistAdd className="h-6 w-6 text-gray-700 font-semibold" />
                                                <PiDownloadSimpleDuotone />
                                                <FaEllipsisV className="text-gray-500" />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
