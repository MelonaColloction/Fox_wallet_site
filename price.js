// ═══════════════════════════════════════════════════════════════
// Fox Wallet - Corrected Live Market Engine
// ═══════════════════════════════════════════════════════════════

(function () {
    "use strict";

    const rawCollections = {
        "0x4b1e65f73d8433043bbe0ab8cb3f118fac662f9a": {
            name: "Fox Eggs Classic NFT",
            basePrice: 9.00,
            startDate: "2026-11-11",
            maxSupply: 100,
            image: "image/guardian.png",
            volatility: 0.05
        },

        "0x6558756D5F7E8D165A29aD6fB15c92412b09DA00": {
            collectionName: "Fox Kingdom Legendary",
            name: "The Celestial Fox King",
            basePrice: 50.00,
            startDate: "2026-11-23",
            maxSupply: 25,
            image: "image/celestial-fox-king.png",
            volatility: 0.05
        },

        "0xcfd6c099bc8b3c91d47d62156aec6ba128eb6b92": {
            name: "Fox Eggs Seasonal NFT",
            basePrice: 10.00,
            startDate: "2026-11-11",
            maxSupply: 100,
            image: "image/autumn.png",
            volatility: 0.05
        }
    };

    const rawTokens = {
        "0xafeabf57f4540e6ae19b3ea34c0d207e06bf20ca": {
            basePrice: 4.00,
            startDate: "2026-11-11",
            volatility: 0.10
        }
    };

    function normalizeAddress(address) {
        return typeof address === "string"
            ? address.trim().toLowerCase()
            : "";
    }

    function normalizeRegistry(registry) {
        const normalized = {};

        for (const [address, value] of Object.entries(registry)) {
            normalized[normalizeAddress(address)] = value;
        }

        return normalized;
    }

    window.NFT_PRICES = {
        collections: normalizeRegistry(rawCollections)
    };

    window.TOKEN_PRICES = normalizeRegistry(rawTokens);

    function stableHash(str) {
        let hash = 0;

        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }

        return Math.abs(hash);
    }

    function toTimestamp(dateString) {
        const timestamp = Math.floor(
            new Date(String(dateString) + "T00:00:00Z").getTime() / 1000
        );

        return Number.isFinite(timestamp) ? timestamp : 0;
    }

    function isBearishDay(contractAddress, targetTime) {
        const date = new Date(targetTime * 1000);

        const year = date.getUTCFullYear();
        const month = date.getUTCMonth() + 1;
        const day = date.getUTCDate();

        const monthKey =
            normalizeAddress(contractAddress) +
            "_bearish_" + year + "_" + month;

        const bearishDays = [];
        let attempts = 0;

        while (bearishDays.length < 8 && attempts < 200) {
            const hash = stableHash(
                monthKey + "_attempt_" + attempts
            );

            const randomDay = (hash % 28) + 1;

            if (!bearishDays.includes(randomDay)) {
                bearishDays.push(randomDay);
            }

            attempts++;
        }

        return bearishDays.includes(day);
    }

    // ═══════════════════════════════════════════════════════════
    // TICK PRICE
    // ═══════════════════════════════════════════════════════════

    window.getTickPrice = function (
        basePrice,
        targetTime,
        startDayTs,
        contractAddress,
        isToken
    ) {
        const base = Number(basePrice);
        const time = Number(targetTime);
        const start = Number(startDayTs);

        if (
            !Number.isFinite(base) ||
            base <= 0 ||
            !Number.isFinite(time) ||
            !Number.isFinite(start)
        ) {
            return 0;
        }

        if (time <= start) return base;

        const daysPassed = (time - start) / 86400;

        const targetPrice = isToken ? 1000000 : 20000;
        const targetDays = 3650;

        const exactDailyGrowthRate =
            Math.pow(targetPrice / base, 1 / targetDays) - 1;

        const trendPrice =
            base * Math.pow(1 + exactDailyGrowthRate, daysPassed);

        const address = normalizeAddress(contractAddress);

        const msTime = Math.floor(time * 1000);

        const tickHash = stableHash(
            address + "_tick_" + msTime
        );

        const tickNoise =
            ((tickHash % 10000) / 10000 - 0.5) * 2 * 0.005;

        const bearish = isBearishDay(address, time);

        const trendBias = bearish ? -0.002 : 0.002;

        const finalPrice =
            trendPrice * (1 + trendBias + tickNoise);

        return Number.isFinite(finalPrice)
            ? Math.max(finalPrice, 0.0001)
            : base;
    };

    // ═══════════════════════════════════════════════════════════
    // LIVE PRICE
    // ═══════════════════════════════════════════════════════════

    window.getLivePrice = function (
        contractAddress,
        basePrice,
        isToken,
        config
    ) {
        const now = Math.floor(Date.now() / 1000);

        const startDate =
            config && config.startDate
                ? config.startDate
                : "2026-11-11";

        const startDayTs = toTimestamp(startDate);

        return window.getTickPrice(
            basePrice,
            now,
            startDayTs,
            contractAddress,
            !!isToken
        );
    };

    // ═══════════════════════════════════════════════════════════
    // CURRENT TOKEN PRICE
    // ═══════════════════════════════════════════════════════════

    window.getCurrentTokenPrice = function (
        contractAddress,
        basePrice,
        volatility,
        config
    ) {
        const address = normalizeAddress(contractAddress);
        const base = Number(basePrice);

        const settings = config || {
            startDate: "2026-11-11"
        };

        if (
            !address ||
            !Number.isFinite(base) ||
            base <= 0
        ) {
            return {
                price: 0,
                change24h: 0
            };
        }

        const startDayTs = toTimestamp(
            settings.startDate || "2026-11-11"
        );

        const now = Math.floor(Date.now() / 1000);

        if (now < startDayTs) {
            return {
                price: Number(base.toFixed(6)),
                change24h: 0
            };
        }

        const isToken = Object.prototype.hasOwnProperty.call(
            window.TOKEN_PRICES,
            address
        );

        const currentPrice = window.getTickPrice(
            base,
            now,
            startDayTs,
            address,
            isToken
        );

        const yesterdayPrice = window.getTickPrice(
            base,
            now - 86400,
            startDayTs,
            address,
            isToken
        );

        const change24h = yesterdayPrice > 0
            ? ((currentPrice / yesterdayPrice) - 1) * 100
            : 0;

        return {
            price: Number(currentPrice.toFixed(6)),
            change24h: Number(change24h.toFixed(2))
        };
    };

    // ═══════════════════════════════════════════════════════════
    // NFT INFORMATION
    // ═══════════════════════════════════════════════════════════

    window.getNFTInfo = function (contractAddress) {
        const address = normalizeAddress(contractAddress);

        const nft = window.NFT_PRICES.collections[address];

        if (!nft) return null;

        const market = window.getCurrentNFTPrice(address);

        return {
            contract: address,

            collectionName:
                nft.collectionName || nft.name,

            name: nft.name,

            basePrice: nft.basePrice,

            currentPrice: market.price,

            change24h: market.change24h,

            startDate: nft.startDate,

            maxSupply: nft.maxSupply,

            image: nft.image,

            volatility: nft.volatility
        };
    };

    // ═══════════════════════════════════════════════════════════
    // CURRENT NFT PRICE
    // ═══════════════════════════════════════════════════════════

    window.getCurrentNFTPrice = function (
        contractAddress,
        basePrice
    ) {
        const address = normalizeAddress(contractAddress);

        const nft = window.NFT_PRICES.collections[address];

        if (!nft) {
            console.error(
                "[Fox Wallet] NFT collection not found:",
                contractAddress
            );

            return {
                price: 0,
                change24h: 0
            };
        }

        // قیمت NFT کاملاً ثابت — بدون نوسان و بدون تغییر ۲۴ ساعته
        const priceBase = Number(
            basePrice == null ? nft.basePrice : basePrice
        );

        const fixed = Number.isFinite(priceBase) && priceBase > 0
            ? priceBase
            : 0;

        return {
            price: Number(fixed.toFixed(6)),
            change24h: 0
        };
    };

    // ═══════════════════════════════════════════════════════════
    // TOKEN INFORMATION
    // ═══════════════════════════════════════════════════════════

    window.getTokenInfo = function (contractAddress) {
        const address = normalizeAddress(contractAddress);

        const info = window.TOKEN_PRICES[address];

        if (!info) return null;

        const current = window.getCurrentTokenPrice(
            address,
            info.basePrice,
            info.volatility,
            info
        );

        return {
            contract: address,
            basePrice: info.basePrice,
            currentPrice: current.price,
            change24h: current.change24h
        };
    };

    // ═══════════════════════════════════════════════════════════
    // PRICE HISTORY / CHART
    // ═══════════════════════════════════════════════════════════

    window.generatePriceHistory = function (
        basePrice,
        timeframe,
        contractAddress,
        config
    ) {
        const address = normalizeAddress(contractAddress);
        const base = Number(basePrice);

        if (
            !address ||
            !Number.isFinite(base) ||
            base <= 0
        ) {
            return [];
        }

        const settings = config || {};

        const startDate =
            settings.startDate || "2026-11-11";

        const startDayTs = toTimestamp(startDate);

        const now = Math.floor(Date.now() / 1000);

        if (!startDayTs || now < startDayTs) {
            return [];
        }

        const secMap = {
            "6h": 21600,
            "1d": 86400,
            "7d": 604800,
            "30d": 2592000,
            "6m": 15552000,
            "1y": 31536000,
            "all": 31536000
        };

        const sec = secMap[timeframe] || 86400;

        const isToken = Object.prototype.hasOwnProperty.call(
            window.TOKEN_PRICES,
            address
        );

        // NFT: قیمت کاملاً ثابت → تاریخچه تخت
        if (!isToken && window.NFT_PRICES.collections[address]) {
            const totalCandles =
                Math.floor((now - startDayTs) / sec) + 1;
            const candles = [];
            const fixed = Number(base.toFixed(6));
            for (let i = 0; i < totalCandles; i++) {
                const time = startDayTs + (i * sec);
                if (time > now) break;
                candles.push({
                    time: time,
                    open: fixed,
                    high: fixed,
                    low: fixed,
                    close: fixed
                });
            }
            return candles;
        }

        const totalCandles =
            Math.floor((now - startDayTs) / sec) + 1;

        const candles = [];

        for (let i = 0; i < totalCandles; i++) {
            const time = startDayTs + (i * sec);

            if (time > now) break;

            const candleEndTime = Math.min(
                time + sec - 1,
                now
            );

            const open = window.getTickPrice(
                base,
                time,
                startDayTs,
                address,
                isToken
            );

            const close = window.getTickPrice(
                base,
                candleEndTime,
                startDayTs,
                address,
                isToken
            );

            const highHash = stableHash(
                address + "_high_" + time
            );

            const lowHash = stableHash(
                address + "_low_" + time
            );

            const high =
                Math.max(open, close) *
                (1 + ((highHash % 50) / 10000));

            const low =
                Math.min(open, close) *
                (1 - ((lowHash % 50) / 10000));

            candles.push({
                time: time,

                open: Number(open.toFixed(6)),

                high: Number(high.toFixed(6)),

                low: Number(
                    Math.max(low, 0.0001).toFixed(6)
                ),

                close: Number(close.toFixed(6))
            });
        }

        return candles;
    };

    console.log(
        "[Fox Wallet] Corrected price.js loaded."
    );

})();
