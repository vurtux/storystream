"use client";
import { useEffect, useRef, useState } from "react";
import { FaBackward, FaForward, FaPlay, FaPause } from "react-icons/fa";
import { HiOutlineDotsVertical } from "react-icons/hi";
import { MdArrowBack, MdSpeed } from "react-icons/md";
import { Clock3, Share2, MoreVertical, Download, CircleCheckBig } from "lucide-react";
import Image from "next/image";
import { isImageKitUrl } from "../../utils/imageKit";
import { useRouter, useSearchParams } from "next/navigation";
import { Dialog } from "primereact/dialog";
import useDashboard from "../../hooks/useDashboard";
import { getContentDownloadCheck, getEpisodeDetail } from "../../app/api/podcast";
import { showError, showSuccess } from "../../utils/toastService";
import { useAudio } from "../../hooks/useAudio";
import slugify from "slugify";
import { getOfflineEpisode, isPodcastDownloaded, playOfflinePodcast, saveEpisodeOffline } from "../../utils/indexDB";
import { trackPageView, buildProductData } from "../../lib/tealiumTracking";

const NO_AUDIO_MESSAGE = "This episode is available with an active StoryStream subscription.";
const PENDING_PAYMENT_MESSAGE = "Insufficient funds detected. Please top up your airtime to complete your subscription or renewal.";
const DOWNLOAD_LIMIT_MESSAGE = "Your download limit for the day has been reached. Please upgrade your plan in My Account > Manage Subscription, or try again tomorrow.";
const DOWNLOAD_FAILED_MESSAGE = "Download failed. Please try again.";
const PENDING_SUBSCRIPTION = 5;
const DAILY_LIMIT_PLAN_ID = "1658";

interface Episode {
  episode_id: number;
  title: string;
  description: string;
  subtitle: string;
  imgid: number;
  episodetype: string;
  keywords: string;
  episode_seq: number;
  duration: number;
  playback_count: number;
  isexplicit: string;
  stream_uri: string;
  stream_url: string;
  download_url: string;
  length: number;
  img_remote_uri: string;
  img_local_uri: string;
  img_height: number;
  img_width: number;
  img_type: string;
  duration_format: string;
  playback_count_format: string;
  added_on: string;
  pubdate: string;
  player_icon_url: string;
  is_billable: number;
}

const defaultEpisode: Episode = {
  episode_id: 0,
  title: "",
  description: "",
  subtitle: "",
  imgid: 0,
  episodetype: "",
  keywords: "",
  episode_seq: 0,
  duration: 0,
  playback_count: 0,
  isexplicit: "",
  stream_uri: "",
  stream_url: "",
  download_url: "",
  length: 0,
  img_remote_uri: "",
  img_local_uri: "",
  img_height: 0,
  img_width: 0,
  img_type: "",
  duration_format: "",
  playback_count_format: "",
  added_on: "",
  pubdate: "",
  player_icon_url: "",
  is_billable: 0,
};

type UserData = {
  userId: string | number;
  isdCode: string;
  mobileNo: string;
  vip: number;
  country: string;
};

export default function PodcastClient({ episode_id, title }: any) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // const episode_id = searchParams?.get("episode_id");

  const {
    audioRef,
    isPlaying,
    setIsPlaying,
    handlePlayPause,
    handlePlay,
    setAudioSrc,
    currentAudio,
    setCurrentAudio,
    audioList,
  } = useAudio();
  const [episodeData, setEpisodeData] = useState<Episode>(defaultEpisode);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showSpeedDialog, setShowSpeedDialog] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [showSubscriptionDialog, setShowSubscriptionDialog] = useState(false);
  const [offlineImgUrl, setOfflineImgUrl] = useState("/images/loginLogo.png");
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [podcastName, setPodcastName] = useState("");
  const [timer, setTimer] = useState(5);
  const [userData, setUserData] = useState<UserData>({
    userId: "",
    isdCode: "",
    mobileNo: "",
    vip: 0,
    country: (typeof window !== "undefined" ? localStorage.getItem("country") : "") || "ZA"
  });

  const handleClockClick = () => setShowSleepTimer(true);

  const handleShareClick = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: episodeData?.title,
          text: episodeData?.subtitle || "Check out this podcast!",
          url: shareUrl,
        });
      } catch (error) {
        console.log("Sharing failed:", error);
      }
    } else {
      await navigator.clipboard.writeText(shareUrl);
      alert("Link copied to clipboard!");
    }
  };

  // Saves the episode for offline play, with the same rules as the download on the book page.
  const handleDownload = async () => {
    let loginData: any = null;
    try {
      loginData = JSON.parse(localStorage.getItem("loginData") || "null");
    } catch {
      loginData = null;
    }
    if (!loginData?.profile) {
      router.push("/auth/login");
      return;
    }
    if (loginData?.vipInfo?.isActive === PENDING_SUBSCRIPTION) {
      showError(PENDING_PAYMENT_MESSAGE);
      return;
    }
    if (loginData.profile.vip !== 1) {
      confirm();
      return;
    }
    if (!episodeData?.stream_url) {
      showError(NO_AUDIO_MESSAGE);
      return;
    }

    const episodeKey = String(episode_id);
    try {
      if (loginData?.vipInfo?.plan_id === DAILY_LIMIT_PLAN_ID) {
        const country = localStorage.getItem("country") || "";
        const check = await getContentDownloadCheck(Number(episode_id), country, loginData.profile.userId);
        if (check?.response?.total_download_available <= 0) {
          showError(DOWNLOAD_LIMIT_MESSAGE);
          return;
        }
      }

      trackPageView({
        pathname: `/episode/${episodeKey}`,
        isLoggedIn: true,
        userId: loginData.profile.userId,
        tealiumEvent: "episode_download",
        customEvent: "episode_download",
        productData: buildProductData({
          productId: episodeKey,
          productName: episodeData.title,
          productPrice: episodeData.is_billable === 1 ? "9.99" : "0",
          productCategory: "Episode",
          productSku: `EP-${episodeKey}`,
          productType: episodeData.is_billable === 1 ? "paid" : "free",
        }),
      });

      await saveEpisodeOffline({
        episode_id: episodeKey,
        img_local_uri: episodeData.img_local_uri,
        stream_uri: episodeData.stream_url,
        title: episodeData.title,
        podcast_name: podcastName,
      });
      // saveEpisodeOffline logs and swallows its own errors, so check what was stored
      if (await isPodcastDownloaded(episodeKey)) {
        setIsDownloaded(true);
        showSuccess("Downloaded successfully!");
      } else {
        showError(DOWNLOAD_FAILED_MESSAGE);
      }
    } catch (error) {
      console.log("Error downloading:", error);
      showError(DOWNLOAD_FAILED_MESSAGE);
    }
  };

  const confirm = () => {
    setShowSubscriptionDialog(true);
    setTimer(5);
  };

  const handleAudioChange = (temp: any) => {
    if (autoPlayTimerRef.current) {
      clearTimeout(autoPlayTimerRef.current);
    }
    console.log(audioList, "audioList");
    setIsPlaying(false);
    if (temp === "plus" && currentAudio < audioList.length - 1) {
      setCurrentAudio(currentAudio + 1);
      router.push(
        `/episode/${encodeURIComponent(audioList[currentAudio + 1])}/${slugify(
          currentAudio.toString(),
          { lower: true }
        )}`
      );
      // router.push(`/episode?episode_id=${encodeURIComponent(audioList[currentAudio + 1])}`);
    }
    if (temp === "minus" && currentAudio > 0) {
      setCurrentAudio(currentAudio - 1);
      router.push(
        `/episode/${encodeURIComponent(audioList[currentAudio - 1])}/${slugify(
          currentAudio.toString(),
          { lower: true }
        )}`
      );
      // router.push(`/episode?episode_id=${encodeURIComponent(audioList[currentAudio - 1])}`);
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate;
    }
  }, [playbackRate, audioRef]);

  const autoPlayTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    let isCancelled = false;

    const fetchData = async () => {
      try {
        const isAlreadyDownloaded = await isPodcastDownloaded(episode_id?.toString());
        if (isAlreadyDownloaded) {
          const podcast_data: any = await playOfflinePodcast(episode_id?.toString(), audioRef);
          if (isCancelled) return;
          setOfflineImgUrl(podcast_data?.imageUrl);
          setIsDownloaded(true);
          console.log(podcast_data?.imageUrl, "podcast_data");
          autoPlayTimerRef.current = setTimeout(() => {
            if (!isCancelled) handlePlay();
          }, 1000);
          return;
        }
        const lang = localStorage.getItem("language");
        const country = localStorage.getItem("country") || "";
        const result = await getEpisodeDetail(
          Number(episode_id),
          lang,
          country
        );
        if (isCancelled) return;
        const ep =
          result?.response?.podcast?.podcast_episode_details?.length > 0
            ? result?.response?.podcast?.podcast_episode_details[0]
            : {};
        setEpisodeData(ep);
        setPodcastName(result?.response?.podcast?.podcast_details?.title || "");
        localStorage.setItem("episodeData", JSON.stringify(ep));
        if (!ep?.stream_url) {
          // the server sends audio only to an active subscriber (a pending or lapsed one gets none)
          showError(NO_AUDIO_MESSAGE);
          return;
        }
        setAudioSrc(ep?.stream_url);
        autoPlayTimerRef.current = setTimeout(() => {
          if (!isCancelled) handlePlay();
        }, 1000);
      } catch (error) {
        console.log("Failed to fetch podcast:", error);
      }
    };

    fetchData();

    return () => {
      isCancelled = true;
      if (autoPlayTimerRef.current) {
        clearTimeout(autoPlayTimerRef.current);
      }
    };
  }, [episode_id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => {
      setCurrentTime(audio.currentTime);
      setDuration(audio.duration);
    };

    audio.addEventListener("timeupdate", updateTime);
    return () => {
      audio.removeEventListener("timeupdate", updateTime);
    };
  }, [audioRef]);

  useEffect(() => {
    if (!showSubscriptionDialog || timer <= 1) return;
    const countdown = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(countdown);
  }, [showSubscriptionDialog, timer]);

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60)
      .toString()
      .padStart(2, "0");
    const seconds = Math.floor(time % 60)
      .toString()
      .padStart(2, "0");
    return `${minutes}:${seconds}`;
  };

  const handleCheck = async (episodeData: any) => {
    if (autoPlayTimerRef.current) {
      clearTimeout(autoPlayTimerRef.current);
    }
    const isVip: any = localStorage.getItem("loginData");
    if (!isVip) {
      confirm();
      return;
    }
    try {
      const parsedData = JSON.parse(isVip);
      if (!parsedData?.profile || parsedData?.profile?.vip !== 1) {
        confirm();
      } else {
        handlePlayPause(episodeData);
      }
    } catch {
      confirm();
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return; // SSR safe

    const rawData = localStorage.getItem("loginData");

    if (!rawData) {
      // no login data, keep default
      return;
    }

    try {
      const parsed = JSON.parse(rawData);

      // Check if parsed data has expected structure
      if (parsed?.profile) {
        setUserData({
          userId: parsed.profile.userId || "",
          isdCode: parsed.profile.isdCode || "",
          mobileNo: parsed.profile.mobileNo || "",
          vip: parsed.profile.vip || 0,
          country: parsed.profile.country || ""
        });
      }
    } catch (error) {
      console.error("Failed to parse loginData:", error);
      // Keep default safe values
      setUserData({
        userId: "",
        isdCode: "",
        mobileNo: "",
        vip: 0,
        country: ""
      });
    }
  }, []);

  const handleSubscribe = async() => {
        if(!userData?.userId || userData?.userId === null || userData?.userId === "") {
            // router.push('/auth/login');
            router.push('/subscribe');

        }
        else {
          router.push('/subscribe');
          //  window.open(
          //   `https://payment.myuze.app/p/index.php?&userid=${userData.userId}&deviceId=${20030107}&country=${userData?.country}&mobileNo=${userData?.mobileNo}&isdCode=${userData?.isdCode}&langCode=en&app_version=3.0.3&build_number=10060&upi=&platform=web&plan=`,
          //   "_self"
          //  );
        }
        setShowSubscriptionDialog(false);
  }

  return (
    <main className="flex flex-col items-center justify-center">
      <div className="w-full flex items-center justify-between mb-4">
        <button onClick={() => router.back()}>
          <MdArrowBack className="text-2xl cursor-pointer" />
        </button>
        <h1 className="font-semibold text-lg">Now Playing</h1>
        <button>
          <HiOutlineDotsVertical className="text-2xl" />
        </button>
      </div>

      <div className="w-full rounded-xl overflow-hidden shadow-lg">
        {episodeData?.img_local_uri || offlineImgUrl ? (
          <Image
            src={episodeData?.img_local_uri || offlineImgUrl}
            unoptimized={isImageKitUrl(episodeData?.img_local_uri || offlineImgUrl)}
            alt="Podcast Cover"
            height={400}
            width={1000}
            className="w-full h-[400px] object-cover"
          />
        ) : (
          <div className="w-full h-[400px] flex items-center justify-center animate-pulse bg-gray-100">
            <span>Loading...</span>
          </div>
        )}
      </div>

      <div className="text-center mt-4">
        <h2 className="font-bold text-lg">
          {episodeData?.title || title || "No title"}
        </h2>
        <p className="text-sm">{episodeData?.subtitle}</p>
      </div>

      <div className="w-full max-w-sm mt-6">
        <input
          type="range"
          min={0}
          max={duration || 0}
          value={currentTime}
          className="w-full accent-purple-500"
          onChange={(e) => {
            const newTime = parseFloat(e.target.value);
            if (audioRef.current) {
              audioRef.current.currentTime = newTime;
            }
            setCurrentTime(newTime);
          }}
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{formatTime(currentTime)}</span>
          <span>{duration ? formatTime(duration) : "00:00"}</span>
        </div>
      </div>

      <div className="flex items-center justify-between w-full max-w-sm mt-6 px-6">
        <button disabled={isDownloaded} onClick={() => handleAudioChange("minus")}>
          <FaBackward className="text-2xl" />
        </button>
        <button
          title="Back 10s"
          onClick={() => {
            if (audioRef.current)
              audioRef.current.currentTime = Math.max(
                audioRef.current.currentTime - 10,
                0
              );
          }}
        >
          <Image
            height={32}
            width={32}
            alt="backward"
            src="/images/backward-icon.png"
          />
        </button>
        <button
          style={{
            background:
              "radial-gradient(92.09% 394.93% at 7.91% 50%, #6B0DFF 0%, #FF6B79 100%)",
          }}
          className="p-4 rounded-full text-white shadow-lg"
          onClick={() => handleCheck(episodeData)}
        >
          {
            isPlaying ? (
              <FaPause className="text-2xl" />
            ) : (
              <FaPlay className="text-2xl cursor-pointer" />
            )
            // <Image height={80} width={80} alt="play" src="/images/Play.png" />
          }
        </button>
        <button
          title="Forward 10s"
          onClick={() => {
            if (audioRef.current)
              audioRef.current.currentTime = Math.min(
                audioRef.current.currentTime + 10,
                duration
              );
          }}
        >
          <Image
            height={32}
            width={32}
            alt="forward"
            src="/images/forward-icon.png"
          />
        </button>
        <button disabled={isDownloaded} onClick={() => handleAudioChange("plus")}>
          <FaForward className="text-2xl" />
        </button>
      </div>

      <div className="w-full flex justify-around items-center py-3 mt-6">
        <MdSpeed
          className="w-5 h-5 text-gray-600 cursor-pointer"
          onClick={() => setShowSpeedDialog(true)}
        />
        {/* <Image height={28} width={28} alt="vector" src="/images/Vector.png" /> */}
        <Clock3
          className="w-5 h-5 text-gray-600 cursor-pointer"
          onClick={handleClockClick}
        />
        {/* <Image height={28} width={28} alt="timer" src="/images/timer.png" /> */}
        <Share2
          className="w-5 h-5 text-gray-600 cursor-pointer"
          onClick={handleShareClick}
        />
        {isDownloaded ? <>
        <CircleCheckBig size={18} className="text-green-600" />
        </> : <>
        <Download
          className="w-5 h-5 text-gray-600 cursor-pointer"
          onClick={handleDownload}
        />
        </>}
      </div>

      {/* Playback Speed Dialog */}
      <Dialog
        header="Playback Speed"
        visible={showSpeedDialog}
        onHide={() => setShowSpeedDialog(false)}
        style={{ width: "300px" }}
        modal
      >
        <div className="flex flex-col gap-3">
          {[0.5, 1, 1.5, 2].map((rate) => (
            <button
              key={rate}
              onClick={() => {
                setPlaybackRate(rate);
                if (audioRef.current) audioRef.current.playbackRate = rate;
                setShowSpeedDialog(false);
              }}
              className={`py-2 px-4 rounded-md text-white ${
                playbackRate === rate ? "bg-purple-600" : "bg-gray-400"
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </Dialog>

      {/* Sleep Timer Dialog */}
      <Dialog
        visible={showSleepTimer}
        onHide={() => setShowSleepTimer(false)}
        header="Set Sleep Timer"
        className="w-80"
        modal
      >
        <div className="flex flex-col gap-2">
          <button
            className="bg-purple-500 text-white py-2 rounded"
            onClick={() => {
              setTimer(15);
              setShowSleepTimer(false);
            }}
          >
            15 Minutes
          </button>
          <button
            className="bg-purple-500 text-white py-2 rounded"
            onClick={() => {
              setTimer(30);
              setShowSleepTimer(false);
            }}
          >
            30 Minutes
          </button>
        </div>
      </Dialog>

      {/* Subscription Dialog */}
      <Dialog
        visible={showSubscriptionDialog}
        onHide={() => setShowSubscriptionDialog(false)}
        header={null}
        closable={false}
        modal
        style={{
          position: "fixed",
          bottom: 0,
          width: "100%",
          borderTopLeftRadius: "1.5rem",
          borderTopRightRadius: "1.5rem",
        }}
        className="bottom-dialog custom-dialog-no-header max-w-md w-full"
      >
        <div className="bg-white text-center w-full px-6 py-4">
          <div className="w-[60px] h-[60px] m-auto mt-6">
            <Image
              width={200}
              height={200}
              className="w-full h-full"
              src="/images/subscriptionLogo.png"
              alt="Subscription Logo"
            />
          </div>
          <h2 className="text-xl font-semibold text-purple-600 mt-4">
            StoryStream Pro
          </h2>
          <p className="text-lg font-bold text-gray-900 my-3">
            Unlock All Shows & Books
            <br />
            with StoryStream Pro
          </p>
          <div className="border border-gray-200"></div>
          <p className="text-gray-600 my-4">
            Subscribe now to enjoy Unlimited Access
          </p>
          <button
            onClick={handleSubscribe}
            style={{
              background:
                "radial-gradient(92.09% 394.93% at 7.91% 50%, #6B0DFF 0%, #FF6B79 100%)",
            }}
            className="text-white py-3 px-6 rounded-xl text-lg font-medium w-full transition hover:opacity-90"
          >
            Subscribe Now {timer > 1 ? `(${timer} Sec)` : "(Pro)"}
          </button>
          <div
            className="text-sm text-gray-600 mt-4 cursor-pointer hover:underline"
            onClick={() => timer === 1 && setShowSubscriptionDialog(false)}
          >
            &larr; I’ll try this later, take me back
          </div>
        </div>
      </Dialog>
    </main>
  );
}
