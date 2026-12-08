import {FaIcons, IconStyles} from "../font-awesome";
import {stylesScreenReaderText} from "../../styles/accessibility";
import React, {useId, useState} from "react";
import Color from "color";
import {css} from "@emotion/react";
import {colours} from "../../styles/theme";
import { useSiteMetadata } from "../../hooks/useSiteMetadata";
import {SecondaryButton} from "../buttons";

enum SocialNetworks {
    facebook = 'facebook',
    twitter = 'twitter',
    whatsapp = 'whatsapp',
    reddit = 'reddit',
    pinterest = 'pinterest',
}

const desaturated = Color(colours.brandPrimary).desaturate(1).toString();

interface SocialButtonProps {
    network: SocialNetworks
    url: string
    title: string
}

const stylesShareSingleButton = css({
    margin: "0 0.1rem",

    "&:first-child": {
      marginLeft: "0.5rem",
    },

    svg: {
        width: "1.2rem",
        height: "1.2rem",
        verticalAlign: "middle",
        fill: desaturated,
    },

    "&:hover, &:focus, &:active": {
    outline: "none",
    border: "none",
    svg: {
        background: colours.infoBlue,
        fill: colours.infoYellow,
        border: `1px solid {$info-blue}`,
        borderRadius: "3px",
    },
}

});

interface SocialButtonProps {
    network: SocialNetworks,
    url: string,
    title: string
}
const SocialButton = ({network, url, title}: SocialButtonProps) => {
    switch(network) {
        case SocialNetworks.facebook:
            return(
                <a title="Facebook" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.facebook.com/sharer/sharer.php?u=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-facebook" />
                    <span css={stylesScreenReaderText}>Facebook</span>
                </a>
            );
        case SocialNetworks.twitter:
            return(
                <a title="Twitter" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://twitter.com/intent/tweet/?text=${ encodeURIComponent(`Take a look at ${title} on Allergy, Asthma and Sinus Centers ${url}`)}` }>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-twitter" />
                    <span css={stylesScreenReaderText}>Twitter</span>
                </a>
            );
        case SocialNetworks.whatsapp:
            return(
                <a title="Whatsapp" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://wa.me/?text=${ encodeURIComponent(`Take a look at ${title} on Allergy, Asthma and Sinus Centers ${url}`)}` }>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-whatsapp" />
                    <span css={stylesScreenReaderText}>Whatsapp</span>
                </a>
            );
        case SocialNetworks.reddit:
            return(
                <a title="Reddit" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.reddit.com/submit/?url=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-reddit" />
                    <span css={stylesScreenReaderText}>Reddit</span>
                </a>
            );
        case SocialNetworks.pinterest:
            return(
                <a title="Pinterest" target="_BLANK" rel="noreferrer" css={stylesShareSingleButton} href={`https://www.pinterest.com/pin/create/button/?url=${ encodeURIComponent(url) }`}>
                    <FaIcons iconStyle={IconStyles.BRANDS} icon="square-pinterest" />
                    <span css={stylesScreenReaderText}>Facebook</span>
                </a>
            );

    }
}

const stylesShareButtons = css({
    color: desaturated,
    fontWeight: "bold",
});

const stylesInstagramToggle = css({
    background: "none",
    border: 0,
    cursor: "pointer",
    minWidth: "1.5rem",
    minHeight: "1.5rem",
    padding: 0,
    "&:focus-visible": {
        outline: `2px solid ${colours.infoBlue}`,
        outlineOffset: "2px",
    },
});

const stylesInstagramOptions = css({
    maxWidth: "30rem",
    marginTop: "0.5rem",
    padding: "0.75rem 0",
    borderTop: `1px solid ${colours.brandPrimary}`,
    fontWeight: "normal",
    p: {margin: "0.5rem 0 0"},
    input: {display: "block", width: "100%", marginTop: "0.5rem", font: "inherit"},
    "[role=status]:not(:empty)": {marginInlineStart: "0.5rem"},
    "& :focus-visible": {outline: `2px solid ${colours.infoBlue}`, outlineOffset: "2px"},
});

interface ShareToSocialsProps {
    className?: string
    pageTitle: string
    path: string,
}
export const ShareButtons = ({pageTitle, path, className}: ShareToSocialsProps): React.ReactElement => {
    const { url: baseURL } = useSiteMetadata();
    const url = baseURL + path;
    const instagramOptionsId = useId();
    const [instagramOpen, setInstagramOpen] = useState(false);
    const [copyStatus, setCopyStatus] = useState<"copied" | "manual" | null>(null);

    async function copyPageLink() {
        try {
            await navigator.clipboard.writeText(url);
            setCopyStatus("copied");
        } catch {
            setCopyStatus("manual");
        }
    }

    return (
        <aside className={className} css={stylesShareButtons}>
            Share on:
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.whatsapp} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.facebook} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.twitter} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.reddit} />
            <SocialButton title={pageTitle} url={url} network={SocialNetworks.pinterest} />
            <button type="button" title="Instagram" aria-label="Share on Instagram"
                aria-expanded={instagramOpen} aria-controls={instagramOptionsId}
                css={[stylesShareSingleButton, stylesInstagramToggle]}
                onClick={() => {
                    setInstagramOpen(!instagramOpen);
                    setCopyStatus(null);
                }}>
                <FaIcons iconStyle={IconStyles.BRANDS} icon="square-instagram" />
            </button>
            <div id={instagramOptionsId} hidden={!instagramOpen} css={stylesInstagramOptions}>
                <SecondaryButton type="button" onClick={copyPageLink}>Copy page link</SecondaryButton>
                <span role="status">
                    {copyStatus === "copied" && "Link copied."}
                    {copyStatus === "manual" && "Select and copy the page link below."}
                </span>
                {copyStatus === "manual" && (
                    <input aria-label="Page link" value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
                )}
                <p><a href="https://www.instagram.com/direct/inbox/" target="_blank" rel="noreferrer">Open Instagram DMs</a> and paste the link into a message.</p>
                <p>For a Story, paste the link into a <strong>Link</strong> sticker in the Instagram app.</p>
            </div>
        </aside>
    );
}

