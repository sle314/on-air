import { bandStatsRoute } from "@/live/band-stats-route";

const route = bandStatsRoute("played");

export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
