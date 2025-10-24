use multiversx_sc::hex_literal::hex;
multiversx_sc::imports!();
multiversx_sc::derive_imports!();

pub type AddLiquidityResultType<M> =
    MultiValue3<EsdtTokenPayment<M>, EsdtTokenPayment<M>, EsdtTokenPayment<M>>;

#[derive(
    TypeAbi,
    TopEncode,
    TopDecode,
    NestedEncode,
    NestedDecode,
    PartialEq,
    Copy,
    Clone,
    Debug,
    ManagedVecItem,
)]
pub enum LpState {
    None,
    Created,
    LpTokenIssued,
    LocalRolesSet,
    SetupCompleted,
}

pub enum BuyResult {
    Success,
    Fail,
}

pub const MAX_PERCENTAGE: u64 = 10_000; // 100%
pub const ISSUE_TOKEN_COST: u64 = 50000000000000000; // 0.05
pub const TOKEN_SUPPLY: u64 = 1_000_000_000;
pub const LOCK_TOKENS_DURATION: u64 = 40;
pub const DECIMALS_MULTIPLIER: u64 = 1000000000000000000;
pub const FIRST_BUY_MAX_PERCENTAGE: u64 = 3000;
pub const BURN_ADDRESS: [u8; 32] =
    hex!("6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7ad6e7a");
pub const CALLBACK_GAS: u64 = 10_000_000;
pub const GAS_PER_PAYMENT: u64 = 2_000_000;
pub const KEEP_EXTRA_GAS: u64 = 15_000_000;

#[multiversx_sc::module]
pub trait StorageModule {
    #[view(getX0Constant)]
    #[storage_mapper("x0_constant")]
    fn x0_constant(&self) -> SingleValueMapper<BigUint>;

    #[view(getY0Constant)]
    #[storage_mapper("y0_constant")]
    fn y0_constant(&self) -> SingleValueMapper<BigUint>;

    #[view(getKConstant)]
    #[storage_mapper("k_constant")]
    fn k_constant(&self) -> SingleValueMapper<BigUint>;

    #[view(getTokenName)]
    #[storage_mapper("token_name")]
    fn token_name(&self) -> SingleValueMapper<ManagedBuffer>;

    #[view(getTokenTicker)]
    #[storage_mapper("token_ticker")]
    fn token_ticker(&self) -> SingleValueMapper<ManagedBuffer>;

    #[view(getLpTokenDisplayName)]
    #[storage_mapper("lp_token_display_name")]
    fn lp_token_display_name(&self) -> SingleValueMapper<ManagedBuffer>;

    #[view(getLpTokenTicker)]
    #[storage_mapper("lp_token_ticker")]
    fn lp_token_ticker(&self) -> SingleValueMapper<ManagedBuffer>;

    #[view(getOwner)]
    #[storage_mapper("owner")]
    fn owner(&self) -> SingleValueMapper<ManagedAddress>;

    #[view(getFirstBuyMaxPercentage)]
    #[storage_mapper("first_buy_max_percentage")]
    fn first_buy_max_percentage(&self) -> SingleValueMapper<BigUint>;

    #[view(getFeesPercentage)]
    #[storage_mapper("fees_percentage")]
    fn fees_percentage(&self) -> SingleValueMapper<BigUint>;

    #[view(getFees)]
    #[storage_mapper("fees")]
    fn fees(&self) -> SingleValueMapper<BigUint>;

    #[view(getTokenId)]
    #[storage_mapper("token_id")]
    fn token_id(&self) -> SingleValueMapper<TokenIdentifier>;

    #[view(getSoldAmount)]
    #[storage_mapper("sold_amount")]
    fn sold_amount(&self) -> SingleValueMapper<BigUint>;

    #[view(getEgldAmount)]
    #[storage_mapper("egld_amount")]
    fn egld_amount(&self) -> SingleValueMapper<BigUint>;

    #[view(getDexThreshold)]
    #[storage_mapper("dex_threshold")]
    fn dex_threshold(&self) -> SingleValueMapper<BigUint>;

    #[view(getDexThresholdReached)]
    #[storage_mapper("dex_threshold_reached")]
    fn dex_threshold_reached(&self) -> SingleValueMapper<bool>;

    #[view(getLpAddress)]
    #[storage_mapper("lp_address")]
    fn lp_address(&self) -> SingleValueMapper<ManagedAddress>;

    #[view(getLpState)]
    #[storage_mapper("lp_state")]
    fn lp_state(&self) -> SingleValueMapper<LpState>;

    #[view(getIssueTokenCooldown)]
    #[storage_mapper("issue_token_cooldown")]
    fn issue_token_cooldown(&self) -> SingleValueMapper<bool>;
}
